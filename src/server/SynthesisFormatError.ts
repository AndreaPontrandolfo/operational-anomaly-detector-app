// eslint-disable-next-line no-restricted-syntax/noClasses
export class SynthesisFormatError extends Error {
  constructor(message: string) {
    super(message);

    this.name = "SynthesisFormatError";
  }
}
