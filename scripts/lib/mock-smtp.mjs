// Minimal local SMTP server for tests: accepts (or rejects) messages and keeps them in memory.
// Listens on 127.0.0.1 only; never relays anything anywhere.
import net from "node:net";

export async function startMockSmtp() {
  const state = { mode: "accept", messages: [] };
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");
    let buffer = "";
    let inData = false;
    let current = { from: "", to: [], data: "" };
    const reply = (line) => socket.write(`${line}\r\n`);
    reply("220 mock.smtp.test ESMTP ready");
    socket.on("data", (chunk) => {
      buffer += chunk;
      for (;;) {
        if (inData) {
          const end = buffer.indexOf("\r\n.\r\n");
          if (end < 0) return;
          current.data = buffer.slice(0, end);
          buffer = buffer.slice(end + 5);
          inData = false;
          state.messages.push({ ...current, to: [...current.to] });
          current = { from: "", to: [], data: "" };
          reply(`250 2.0.0 Ok: queued as MOCK${state.messages.length}`);
          continue;
        }
        const newline = buffer.indexOf("\r\n");
        if (newline < 0) return;
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 2);
        const command = line.slice(0, 4).toUpperCase();
        if (command === "EHLO") { socket.write("250-mock.smtp.test\r\n250-SIZE 10485760\r\n250 8BITMIME\r\n"); }
        else if (command === "HELO") reply("250 mock.smtp.test");
        else if (command === "MAIL") { current.from = line.slice(10); reply("250 2.1.0 Ok"); }
        else if (command === "RCPT") {
          if (state.mode === "reject") reply("550 5.1.1 Mailbox unavailable");
          else { current.to.push(line.slice(8)); reply("250 2.1.5 Ok"); }
        }
        else if (command === "DATA") { inData = true; reply("354 End data with <CR><LF>.<CR><LF>"); }
        else if (command === "RSET") { current = { from: "", to: [], data: "" }; reply("250 2.0.0 Ok"); }
        else if (command === "NOOP") reply("250 2.0.0 Ok");
        else if (command === "QUIT") { reply("221 2.0.0 Bye"); socket.end(); return; }
        else reply("502 5.5.2 Command not implemented");
      }
    });
    socket.on("error", () => {});
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    port: server.address().port,
    get messages() { return state.messages; },
    setMode(mode) { state.mode = mode; },
    clear() { state.messages.length = 0; },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
