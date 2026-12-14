import { createIpcMessage } from "./flight_ipc";
import { AsyncRecordBatchStreamReader, Schema } from "apache-arrow";

import { arrow } from "./generated/flight";
import { Stream } from "./grpc_util";
import { RecordBatchStreamReader } from "apache-arrow";
import { pipe, filter, map } from "iter-ops";

/**
 * An async iterator of Arrow record batches that also has a schema.
 */
export class RecordBatchStream {
  private batches: AsyncRecordBatchStreamReader;
  /**
   * The schema of the record batches.
   */
  schema: Schema;

  constructor(batches: AsyncRecordBatchStreamReader, schema: Schema) {
    this.batches = batches;
    this.schema = schema;
  }

  /**
   * Creates a new RecordBatchStream from a Flight data stream.
   * @param dataStream A stream of FlightData messages
   * @param schema The schema of the stream
   * @returns A RecordBatchStream
   */
  public static async create(
    dataStream: Stream<arrow.flight.protocol.IFlightData, arrow.flight.protocol.IFlightData>,
    schema: Schema,
  ): Promise<RecordBatchStream> {
    // RecordBatchStreamReader doesn't know how to read flight data but it does know how to read an IPC
    // stream and flight data is close enough.
    // We create an async iterator of byte buffers and then create a RecordBatchStreamReader from that.
    const messages = pipe(
      dataStream.responses,
      filter((envelope) => !!envelope.data),
      map((envelope) => createIpcMessage(envelope.data!)),
    );

    const batches = await RecordBatchStreamReader.from(messages);

    return new RecordBatchStream(batches, schema);
  }

  // This marks the class as an async iterable.
  public [Symbol.asyncIterator]() {
    return this.batches[Symbol.asyncIterator]();
  }
}
