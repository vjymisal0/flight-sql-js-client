import type { arrow } from "./generated/flight";

// Creates an IPC stream message from a FlightData message.
//
// Note: this introduces a data copy.  It would be better to avoid this.
// However, this will require changes to the Arrow package (I think) to allow for
// the header and body to be in separate buffers.
export function createIpcMessage(data: arrow.flight.protocol.IFlightData): Uint8Array {
  if (!data.dataHeader || !data.dataBody) {
    throw new Error("Data header or body missing");
  }

  const headerLength = data.dataHeader.length;
  const padBytes = (8 - (headerLength & 7)) & 7;

  // TODO: Avoid copy
  const ipcMessage = new Uint8Array(8 + data.dataHeader?.length + padBytes + data.dataBody?.length);
  // Continuation header
  ipcMessage[0] = 0xff;
  ipcMessage[1] = 0xff;
  ipcMessage[2] = 0xff;
  ipcMessage[3] = 0xff;
  // Header length
  new DataView(ipcMessage.buffer, 4, 4).setInt32(0, headerLength, true);
  // Header
  ipcMessage.set(data.dataHeader!, 8);
  // Pad bytes
  ipcMessage.fill(0, 8 + data.dataHeader?.length, 8 + data.dataHeader?.length + padBytes);
  // Body
  ipcMessage.set(data.dataBody!, data.dataHeader?.length + 8 + padBytes);

  return ipcMessage;
}
