export type CsvValidationErrorCode =
  | "EMPTY_FILE"
  | "FILE_TOO_LARGE"
  | "TOO_MANY_ROWS"
  | "MISSING_HEADERS"
  | "PARSE_ERROR";

// eslint-disable-next-line no-restricted-syntax/noClasses
export class CsvValidationError extends Error {
  readonly code: CsvValidationErrorCode;
  readonly missingHeaders: string[];

  constructor(
    code: CsvValidationErrorCode,
    message: string,
    { missingHeaders = [] }: { missingHeaders?: string[] } = {},
  ) {
    super(message);

    this.name = "CsvValidationError";
    this.code = code;
    this.missingHeaders = missingHeaders;
  }
}
