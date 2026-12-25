const serverless = require("serverless-http");
const mongoose = require("mongoose");
const createApp = require("../server");
const dispatch = serverless(createApp(), { binary: ["image/*"] });
let connecting;

exports.handler = async (event, context) => {
  context.callbackWaitsForEmptyEventLoop = false;
  try {
    if (!connecting || mongoose.connection.readyState === 0) {
      connecting = createApp.connectStore({
        maxPoolSize: 3,
        serverSelectionTimeoutMS: 8000,
      });
    }
    await connecting;
  } catch {
    connecting = undefined;
    return {
      statusCode: 503,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
      body: JSON.stringify({
        message: "Database unavailable. Check the deployment settings.",
      }),
    };
  }
  const path = event.path.replace(/^\/\.netlify\/functions\/store(?=\/)/, "");
  if (!/^\/(api|uploads)\//.test(path))
    return { statusCode: 404, body: "Not found" };
  const ip = event.headers["x-nf-client-connection-ip"] || "127.0.0.1";
  const headers = { ...event.headers };
  delete headers["x-forwarded-for"];
  return dispatch(
    {
      ...event,
      path,
      headers,
      multiValueHeaders: undefined,
      requestContext: { identity: { sourceIp: ip } },
    },
    context,
  );
};
