const generateCode = require("./generateCode");

function isDuplicateKey(error) {
  return error && error.code === 11000;
}

async function createGeneratedLink(Link, originalUrl) {
  // MongoDB's unique index remains authoritative if two requests collide.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await Link.create({
        originalUrl,
        shortCode: generateCode()
      });
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
    }
  }

  const error = new Error("A short code could not be generated. Please try again.");
  error.code = "SHORT_CODE_GENERATION_FAILED";
  throw error;
}

module.exports = createGeneratedLink;
