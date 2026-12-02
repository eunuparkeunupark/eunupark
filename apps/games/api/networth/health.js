const { MODEL, hasKey, passOk } = require("./_lib");

module.exports = (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ ai: hasKey(), passOk: passOk(req), model: MODEL });
};
