const { randomBytes } = require("node:crypto");

function generateCode() {
  // Ten lowercase hexadecimal characters give a compact, URL-safe random code.
  return randomBytes(5).toString("hex");
}

module.exports = generateCode;
