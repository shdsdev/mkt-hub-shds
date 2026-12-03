export class SignatureError extends Error {
  constructor(public readonly status: 400 | 401 | 403 | 404 | 503, message: string) {
    super(message);
    this.name = "SignatureError";
  }
}

// A confirmed database rejection, distinct from a timeout with unknown commit outcome.
export class AssetMetadataRejected extends Error {}
