import { RecordBatchStreamReader, type RecordBatch } from "apache-arrow";
import { createChannel, createClient, Metadata } from "nice-grpc-web";
import { makeCmd } from "./command";
import { createIpcMessage } from "./flight_ipc";
import { arrow } from "./generated/flight";
import { arrow as fsql } from "./generated/flightsql";

interface Codec<T> {
  encode(value: T): { finish(): Uint8Array };
  decode(bytes: Uint8Array): T;
}

function method<Request, Response, Streaming extends boolean>(
  name: string,
  request: Codec<Request>,
  response: Codec<Response>,
  responseStream: Streaming,
) {
  return {
    path: "/arrow.flight.protocol.FlightService/" + name,
    requestStream: false as const,
    responseStream,
    requestSerialize: (value: Request) => request.encode(value).finish(),
    requestDeserialize: (bytes: Uint8Array) => request.decode(bytes),
    responseSerialize: (value: Response) => response.encode(value).finish(),
    responseDeserialize: (bytes: Uint8Array) => response.decode(bytes),
    options: {},
  };
}

const protocol = arrow.flight.protocol;
const service = {
  getFlightInfo: method("GetFlightInfo", protocol.FlightDescriptor, protocol.FlightInfo, false),
  doGet: method("DoGet", protocol.Ticket, protocol.FlightData, true),
};

/** Execute read queries through a gRPC-Web proxy for an Arrow Flight SQL server. */
export class BrowserClient {
  private readonly rpc;
  constructor(url: string) {
    this.rpc = createClient(service, createChannel(url));
  }

  async *query(
    sql: string,
    options: { headers?: Record<string, string>; signal?: AbortSignal } = {},
  ): AsyncGenerator<RecordBatch> {
    const descriptor = makeCmd(fsql.flight.protocol.sql.CommandStatementQuery, { query: sql });
    const call = { metadata: Metadata(options.headers), signal: options.signal };
    const info = await this.rpc.getFlightInfo(descriptor, call);
    for (const endpoint of info.endpoint ?? []) {
      if (endpoint.location?.length) throw new Error("Remote Flight endpoints are unsupported");
      if (!endpoint.ticket) throw new Error("No ticket provided by server");
      const stream = this.rpc.doGet(endpoint.ticket, call);
      async function* ipcMessages() {
        for await (const data of stream) {
          if (data.dataHeader?.length) yield createIpcMessage(data);
        }
      }
      const reader = await RecordBatchStreamReader.from(ipcMessages());
      yield* reader;
    }
  }
}
