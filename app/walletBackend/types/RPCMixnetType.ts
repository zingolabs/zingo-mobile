// Raw payload of the network status FFI call; every field is untrusted until a transform validates it.
export type RPCNetworkStatusType = {
  indexer?: { status?: string; label?: string; severity?: string };
  nym?: { state?: string; attempt?: number; cause?: string } | null;
};
