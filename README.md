# JavaScript Client for FlightSQL

This is a JavaScript client for FlightSQL. It allows you to easily query FlightSQL servers from your JavaScript applications.

Warning: This client is still experimental and in heavy development. If you'd like to help contribute, please reach out to us
at the [LanceDB Discord server](https://discord.gg/G5DcmnZWKB).

Currently all testing is done on Node.

## Installation

You can install the client using npm:

```bash
npm install @lancedb/arrow-flight-sql-client
```

## Usage

To use the client, you first need to connect to your database:

```javascript
import { Client } from "@lancedb/arrow-flight-sql-client";

const client = await Client.connect({
  host: "mydb.com:10025",
  username: "lancedb",
  password: "password",
});
```

Once you have connected to your database, you can run queries:

```javascript
const result = await client.query("SELECT * FROM flights WHERE origin = 'SFO'");
```

Query results can be returned in a variety of formats but the simplest thing to do is to return them as an array of objects:

```javascript
interface FlightRecord {
    origin: string;
    destination: string;
}

const flights = (await result.collectToObjects()) as FlightRecord[];
console.log(flights);
```

## Arrow Integration

The client can return query results as an Arrow table. Transferring Arrow data across JavaScript API boundaries
is tricky because the Arrow package uses a number of `instanceof` checks to determine the type of objects. For
these to work correctly, the Arrow package your application is using must be the exact same version
used by this package. In addition, the Arrow package must be loaded in the same context as this package.
This process can often fail in the presence of bundlers like Webpack or Rollup.

If you are using a bundler, it is recommended to use `collectToObjects` instead.

If you would like to improve this situation I encourage you to make a stab at
[this Github issue](https://github.com/lancedb/flight-sql-js-client/issues/11).

### Querying from a browser

Point the browser client at a binary gRPC-Web endpoint, such as an Envoy proxy
with the gRPC-Web filter in front of your Flight SQL server. Route
`GetFlightInfo` and the server-streaming `DoGet` method on
`arrow.flight.protocol.FlightService` to the same backend. For cross-origin
deployments, configure the proxy to allow the application's origin and request
headers and expose the gRPC status headers.

```ts
import { BrowserClient } from "@lancedb/arrow-flight-sql-client/browser";

const client = new BrowserClient("https://flight.example.com");
for await (const batch of client.query("SELECT 42 AS answer", {
  headers: { authorization: `Bearer ${accessToken}` },
})) {
  console.log(batch.toArray());
}
```

Supply a token issued by your application or configure authentication at the
proxy. The browser client skips Flight's bidirectional username/password
handshake. Query results must be available at the proxy endpoint. Pass an
`AbortSignal` in the query options to cancel an in-flight request.
