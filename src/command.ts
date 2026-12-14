import { arrow } from "./generated/flight";
import { google } from "./generated/any";

// Some quick duck-typing to state what we expect from protobuf messages
interface WriterLike {
  finish(): Uint8Array;
}

// Some quick duck-typing to state what we expect from protobuf messages
interface MessageLike {
  getTypeUrl(prefix?: string): string;
  encode(message: unknown): WriterLike;
}

// Helper method to create a protobuf Any message
function packAny(message: MessageLike, thing: unknown): Uint8Array {
  const packed: google.protobuf.IAny = {
    typeUrl: message.getTypeUrl(),
    value: message.encode(thing).finish(),
  };
  return google.protobuf.Any.encode(packed).finish();
}

// A "command" is a type of Flight descriptor that has no path.  FlightSQL makes frequent use of these.
export function makeCmd(message: MessageLike, thing: unknown): arrow.flight.protocol.IFlightDescriptor {
  const cmd = packAny(message, thing);
  return {
    type: arrow.flight.protocol.FlightDescriptor.DescriptorType.CMD,
    cmd,
  };
}
