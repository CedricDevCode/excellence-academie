declare module 'pdf-parse' {
  type PdfParseResult = {
    text: string;
    numpages?: number;
    info?: unknown;
    metadata?: unknown;
  };

  function parse(buffer: Buffer): Promise<PdfParseResult>;

  export default parse;
}
