import { expect, it } from "vitest";
import { sanitize } from "../../src/domain/util.js";
it("removes ANSI, terminal hyperlinks, control actions and carriage returns", () => {
  const esc = String.fromCharCode(27);
  expect(sanitize(`${esc}[31mred${esc}[0m\r\ntext`)).toBe("red\ntext");
  expect(sanitize(`${esc}]8;;https://example.test${esc}\\link${esc}]8;;${esc}\\`)).toBe("link");
  expect(sanitize(`a${String.fromCharCode(0)}b`)).toBe("ab");
});
