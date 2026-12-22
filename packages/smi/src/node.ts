/** Node-only SMI entry point. Keep worker_threads and other Node builtins out of renderer imports. */
export {
  createNodeParserClient,
  createParserJobRequest,
  ParserWorkerError,
} from './worker/node-client';
export type {
  NodeParserClient,
  NodeParserClientOptions,
  ParserClientJob,
  ParserClientJobOptions,
  ParserWorkerFailureCode,
} from './worker/node-client';
