import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import Tesseract from 'tesseract.js';
import type { TransactionKind } from '@nemo/shared';
import { AppError } from '../errors/app-error.js';

const executeFile = promisify(execFile);
const maximumPdfPages = 50;
const maximumOcrPages = 20;
const maximumExtractedTransactions = 2000;
const maximumOutputBytes = 8 * 1024 * 1024;
const externalCommandTimeoutMs = 30_000;

export interface ExtractedStatementTransaction {
  transactionDate: Date;
  amountPaise: number;
  description: string;
  kind: TransactionKind;
}

export interface ProcessedStatement {
  pageCount: number;
  ocrUsed: boolean;
  transactions: ExtractedStatementTransaction[];
}

export interface StatementParser {
  supports(text: string): boolean;
  parse(text: string): ExtractedStatementTransaction[];
}

export interface StatementProcessor {
  process(pdf: Buffer): Promise<ProcessedStatement>;
}

interface TableColumns {
  date: number;
  description: number;
  debit: number;
  credit: number;
  balance?: number;
}

const datePattern =
  /\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})\b/;

function findColumnStart(line: string, pattern: RegExp): number {
  return pattern.exec(line)?.index ?? -1;
}

function tableColumns(line: string): TableColumns | null {
  const date = findColumnStart(
    line,
    /\b(?:transaction\s+date|txn\.?\s*date|date)\b/i,
  );
  const description = findColumnStart(
    line,
    /\b(?:description|narration|particulars|remarks|transaction\s+details)\b/i,
  );
  const debit = findColumnStart(line, /\b(?:withdrawals?|debits?)\b/i);
  const credit = findColumnStart(line, /\b(?:deposits?|credits?)\b/i);
  const balance = findColumnStart(line, /\b(?:closing\s+)?balance\b/i);

  if (
    date < 0 ||
    description <= date ||
    debit < 0 ||
    credit < 0 ||
    debit === credit
  ) {
    return null;
  }
  return {
    date,
    description,
    debit,
    credit,
    ...(balance > Math.max(debit, credit) ? { balance } : {}),
  };
}

function columnText(
  line: string,
  start: number,
  columns: TableColumns,
): string {
  const boundaries = [
    columns.date,
    columns.description,
    columns.debit,
    columns.credit,
    ...(columns.balance === undefined ? [] : [columns.balance]),
  ]
    .filter((boundary) => boundary > start)
    .sort((left, right) => left - right);
  const end = boundaries[0] ?? line.length;
  return line.slice(start, end);
}

function parseTransactionDate(value: string): Date | null {
  const match = datePattern.exec(value);
  const dateText = match?.[0];
  if (!dateText) {
    return null;
  }

  let year: number;
  let month: number;
  let day: number;
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(dateText);
  const numericMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(
    dateText,
  );
  const namedMatch = /^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/.exec(dateText);

  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else if (numericMatch) {
    day = Number(numericMatch[1]);
    month = Number(numericMatch[2]);
    year = Number(numericMatch[3]);
    if (year < 100) {
      year += 2000;
    }
  } else if (namedMatch) {
    day = Number(namedMatch[1]);
    year = Number(namedMatch[3]);
    const monthName = namedMatch[2]?.slice(0, 3).toLowerCase();
    month =
      monthName === 'jan'
        ? 1
        : monthName === 'feb'
          ? 2
          : monthName === 'mar'
            ? 3
            : monthName === 'apr'
              ? 4
              : monthName === 'may'
                ? 5
                : monthName === 'jun'
                  ? 6
                  : monthName === 'jul'
                    ? 7
                    : monthName === 'aug'
                      ? 8
                      : monthName === 'sep'
                        ? 9
                        : monthName === 'oct'
                          ? 10
                          : monthName === 'nov'
                            ? 11
                            : monthName === 'dec'
                              ? 12
                              : 0;
  } else {
    return null;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    !Number.isFinite(parsed.getTime()) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }
  return parsed;
}

function parseAmountPaise(value: string): number | null {
  const normalized = value
    .replace(/^(?:INR|Rs\.?)\s*/i, '')
    .replace(/[₹,\s]/g, '')
    .replace(/\s*(?:DR|CR)$/i, '')
    .trim();
  if (!normalized || normalized === '-' || normalized === '—') {
    return null;
  }

  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(normalized);
  if (!match) {
    throw new AppError(
      422,
      'STATEMENT_AMOUNT_UNREADABLE',
      'A transaction amount could not be read safely. This statement format needs review.',
    );
  }
  const paise = BigInt(match[1] ?? '0') * 100n +
    BigInt((match[2] ?? '').padEnd(2, '0') || '0');
  if (paise < 1n || paise > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new AppError(
      422,
      'STATEMENT_AMOUNT_OUT_OF_RANGE',
      'A transaction amount is outside the supported range.',
    );
  }
  return Number(paise);
}

function amountColumnStart(
  columns: TableColumns,
  kind: 'debit' | 'credit',
): number {
  return columns[kind];
}

export class GenericBankStatementParser implements StatementParser {
  supports(text: string): boolean {
    return text.split(/\r?\n/).some((line) => tableColumns(line) !== null);
  }

  parse(text: string): ExtractedStatementTransaction[] {
    const lines = text.split(/\r?\n/);
    const headerIndex = lines.findIndex((line) => tableColumns(line) !== null);
    const header = lines[headerIndex];
    const columns = header ? tableColumns(header) : null;
    if (!columns) {
      throw new AppError(
        422,
        'UNSUPPORTED_STATEMENT_FORMAT',
        'Nemo could not identify a supported date, description, debit, and credit table in this PDF.',
      );
    }

    const transactions: ExtractedStatementTransaction[] = [];
    for (const line of lines.slice(headerIndex + 1)) {
      const dateText = line.slice(columns.date, columns.description);
      const transactionDate = parseTransactionDate(dateText);
      if (!transactionDate) {
        continue;
      }

      const descriptionEnd = Math.min(columns.debit, columns.credit);
      const description = line
        .slice(columns.description, descriptionEnd)
        .replace(/\s+/g, ' ')
        .trim();
      const debitPaise = parseAmountPaise(
        columnText(line, amountColumnStart(columns, 'debit'), columns),
      );
      const creditPaise = parseAmountPaise(
        columnText(line, amountColumnStart(columns, 'credit'), columns),
      );
      const amountPaise = debitPaise ?? creditPaise;

      if (!description || amountPaise === null) {
        throw new AppError(
          422,
          'STATEMENT_ROW_UNREADABLE',
          'A dated statement row could not be read completely. Nemo did not import partial results.',
        );
      }
      if (debitPaise !== null && creditPaise !== null) {
        throw new AppError(
          422,
          'STATEMENT_ROW_AMBIGUOUS',
          'A statement row contains both debit and credit amounts. Nemo did not import partial results.',
        );
      }
      transactions.push({
        transactionDate,
        amountPaise,
        description,
        kind: debitPaise === null ? 'income' : 'expense',
      });
      if (transactions.length > maximumExtractedTransactions) {
        throw new AppError(
          413,
          'STATEMENT_TRANSACTION_LIMIT_EXCEEDED',
          'This PDF contains too many transactions to review in one statement.',
        );
      }
    }
    return transactions;
  }
}

async function runCommand(
  command: string,
  args: string[],
  missingCommandCode: string,
  missingCommandMessage: string,
): Promise<string> {
  try {
    const { stdout } = await executeFile(command, args, {
      encoding: 'utf8',
      timeout: externalCommandTimeoutMs,
      maxBuffer: maximumOutputBytes,
      windowsHide: true,
    });
    return stdout;
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'ENOENT'
    ) {
      throw new AppError(503, missingCommandCode, missingCommandMessage);
    }
    throw new AppError(
      422,
      'PDF_PROCESSING_FAILED',
      'Nemo could not safely read this PDF. Try another statement file.',
    );
  }
}

async function renderAndRecognizePage(
  pdfPath: string,
  pageNumber: number,
  directory: string,
  worker: Tesseract.Worker,
): Promise<string> {
  const outputPrefix = join(directory, `ocr-page-${pageNumber}`);
  await runCommand(
    'pdftoppm',
    [
      '-f',
      String(pageNumber),
      '-l',
      String(pageNumber),
      '-singlefile',
      '-png',
      '-r',
      '160',
      pdfPath,
      outputPrefix,
    ],
    'PDF_RENDERER_UNAVAILABLE',
    'Scanned PDF processing requires Poppler utilities on the backend.',
  );
  const image = await readFile(`${outputPrefix}.png`);
  const result = await worker.recognize(image);
  return result.data.text;
}

function isMeaningfulPageText(text: string): boolean {
  return text.replace(/\s/g, '').length >= 24;
}

export function createDefaultStatementProcessor(
  parsers: readonly StatementParser[] = [new GenericBankStatementParser()],
): StatementProcessor {
  const require = createRequire(import.meta.url);
  const languagePackage = dirname(
    require.resolve('@tesseract.js-data/eng'),
  );
  const languagePath = join(languagePackage, '4.0.0_best_int');

  return {
    async process(pdf) {
      const directory = await mkdtemp(join(tmpdir(), 'nemo-statement-'));
      const pdfPath = join(directory, 'statement.pdf');
      try {
        await writeFile(pdfPath, pdf, { mode: 0o600, flag: 'wx' });
        const info = await runCommand(
          'pdfinfo',
          [pdfPath],
          'PDF_TOOLS_UNAVAILABLE',
          'PDF processing requires Poppler utilities on the backend.',
        );
        const pageCountMatch = /^Pages:\s+(\d+)\s*$/m.exec(info);
        const pageCount = Number(pageCountMatch?.[1]);
        if (!Number.isSafeInteger(pageCount) || pageCount < 1) {
          throw new AppError(
            422,
            'PDF_PAGE_COUNT_UNAVAILABLE',
            'Nemo could not determine how many pages this PDF contains.',
          );
        }
        if (pageCount > maximumPdfPages) {
          throw new AppError(
            413,
            'PDF_PAGE_LIMIT_EXCEEDED',
            `Statements may contain at most ${maximumPdfPages} pages.`,
          );
        }

        const rawPages = await runCommand(
          'pdftotext',
          ['-layout', pdfPath, '-'],
          'PDF_TOOLS_UNAVAILABLE',
          'PDF processing requires Poppler utilities on the backend.',
        );
        const textPages = rawPages.split('\f').slice(0, pageCount);
        while (textPages.length < pageCount) {
          textPages.push('');
        }
        const scannedPageNumbers = textPages
          .map((page, index) =>
            isMeaningfulPageText(page) ? null : index + 1,
          )
          .filter((page): page is number => page !== null);

        let worker: Tesseract.Worker | null = null;
        try {
          if (scannedPageNumbers.length > maximumOcrPages) {
            throw new AppError(
              413,
              'OCR_PAGE_LIMIT_EXCEEDED',
              `OCR is limited to ${maximumOcrPages} scanned pages per statement.`,
            );
          }
          if (scannedPageNumbers.length) {
            worker = await Tesseract.createWorker(
              'eng',
              Tesseract.OEM.LSTM_ONLY,
              {
                langPath: languagePath,
                cachePath: directory,
                gzip: true,
                logger: () => undefined,
              },
            );
            for (const pageNumber of scannedPageNumbers) {
              textPages[pageNumber - 1] = await renderAndRecognizePage(
                pdfPath,
                pageNumber,
                directory,
                worker,
              );
            }
          }

          const text = textPages.join('\n');
          const parser = parsers.find((candidate) => candidate.supports(text));
          if (!parser) {
            throw new AppError(
              422,
              'UNSUPPORTED_STATEMENT_FORMAT',
              'This statement layout is not supported yet. No transactions were imported.',
            );
          }
          return {
            pageCount,
            ocrUsed: scannedPageNumbers.length > 0,
            transactions: parser.parse(text),
          };
        } finally {
          if (worker) {
            await worker.terminate();
          }
        }
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    },
  };
}
