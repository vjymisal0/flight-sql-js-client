import { expect, jest, test, afterEach } from "@jest/globals";
import { Message, MessageReader, tableFromArrays, tableToIPC } from "apache-arrow";
import { BrowserClient } from "./browser";
import { arrow } from "./generated/flight";
import { arrow as fsql } from "./generated/flightsql";
import { google } from "./generated/any";

const protocol = arrow.flight.protocol;

function frame(payload: Uint8Array, flag = 0) {
  const output = Buffer.alloc(5 + payload.length);
  output[0] = flag;
  output.writeUInt32BE(payload.length, 1);
  output.set(payload, 5);
  return output;
}

function reply(messages: Uint8Array[], status = "grpc-status: 0") {
  return new Response(
    Buffer.concat([...messages.map((message) => frame(message)), frame(Buffer.from(status + "\r\n"), 128)]),
  );
}

afterEach(() => {
  jest.restoreAllMocks();
});

test("executes a SQL statement and reads a ticket as an Arrow stream", async () => {
  const ticket = Uint8Array.of(17);
  const fetch = jest.spyOn(globalThis, "fetch");
  fetch.mockImplementationOnce(async (url, options) => {
    expect(String(url)).toMatch(/FlightService\/GetFlightInfo$/);
    expect(new Headers(options?.headers).get("authorization")).toBe("Bearer test");
    const descriptor = protocol.FlightDescriptor.decode((options?.body as Uint8Array).subarray(5));
    const command = google.protobuf.Any.decode(descriptor.cmd);
    expect(command.typeUrl).toBe(fsql.flight.protocol.sql.CommandStatementQuery.getTypeUrl());
    expect(fsql.flight.protocol.sql.CommandStatementQuery.decode(command.value).query).toBe("SELECT 42");
    return reply([protocol.FlightInfo.encode({ endpoint: [{ ticket: { ticket } }] }).finish()]);
  });
  fetch.mockImplementationOnce(async (url, options) => {
    expect(String(url)).toMatch(/FlightService\/DoGet$/);
    expect(new Headers(options?.headers).get("authorization")).toBe("Bearer test");
    expect(Array.from(protocol.Ticket.decode((options?.body as Uint8Array).subarray(5)).ticket)).toEqual([17]);
    const reader = new MessageReader(tableToIPC(tableFromArrays({ answer: [42] })));
    const messages = [];
    for (const message of reader) {
      messages.push(
        protocol.FlightData.encode({
          dataHeader: Message.encode(message),
          dataBody: reader.readMessageBody(message.bodyLength),
        }).finish(),
      );
    }
    return reply(messages);
  });
  const client = new BrowserClient("https://proxy.example");
  const values = [];
  for await (const batch of client.query("SELECT 42", { headers: { authorization: "Bearer test" } })) {
    values.push(...batch.getChild("answer")!.toArray());
  }
  expect(values).toEqual([42]);
});

test("reports gRPC status errors from the proxy", async () => {
  jest.spyOn(globalThis, "fetch").mockResolvedValue(reply([], "grpc-status: 7\r\ngrpc-message: denied"));
  const rows = new BrowserClient("https://proxy.example").query("SELECT 42");
  await expect(rows.next()).rejects.toThrow(/denied/);
});
