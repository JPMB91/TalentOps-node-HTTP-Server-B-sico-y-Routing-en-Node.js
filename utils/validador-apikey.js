const API_KEY = "apikeyusopermitido";

function validadorApiKey(request) {
  const key = request.headers["x-api-key"];

  return key === API_KEY;
}

module.exports = validadorApiKey;