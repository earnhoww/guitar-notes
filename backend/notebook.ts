import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { readNotebook } from "../src/lib/notebook.ts";
import { handleSession, type SessionEvent } from "./session.ts";

type NotebookEvent = SessionEvent & {
  requestContext?: {
    http?: { method?: string };
    authorizer?: { jwt?: { claims?: Record<string, unknown> } };
  };
};

const endpoint =
  process.env.AWS_ENDPOINT_URL_S3 ?? process.env.AWS_ENDPOINT_URL;
const s3 = new S3Client({ endpoint, forcePathStyle: Boolean(endpoint) });
const maxNotebookBytes = 2 * 1024 * 1024;

function response(
  statusCode: number,
  body?: string,
  headers?: Record<string, string>,
) {
  const responseHeaders: Record<string, string> = {
    "cache-control": "no-store",
    ...headers,
  };
  if (body !== undefined) {
    responseHeaders["content-type"] = "application/json";
  }
  return { statusCode, headers: responseHeaders, body };
}

function errorResponse(
  statusCode: number,
  message: string,
  headers?: Record<string, string>,
) {
  return response(statusCode, JSON.stringify({ message }), headers);
}

async function getNotebook(Bucket: string, Key: string) {
  try {
    const { Body, ETag } = await s3.send(new GetObjectCommand({ Bucket, Key }));
    if (!Body || !ETag) {
      throw new Error("S3 returned a notebook without a body or ETag.");
    }
    return response(200, await Body.transformToString(), { etag: ETag });
  } catch (error) {
    if (
      error instanceof S3ServiceException &&
      (error.name === "NoSuchKey" || error.name === "NotFound")
    ) {
      return errorResponse(404, "No notebook has been saved yet.");
    }
    throw error;
  }
}

async function saveNotebook(event: NotebookEvent, Bucket: string, Key: string) {
  // API Gateway normalizes HTTP API event header names to lowercase.
  const ifMatch = event.headers?.["if-match"];
  const ifNoneMatch = event.headers?.["if-none-match"];
  if (ifMatch === undefined && ifNoneMatch === undefined) {
    return errorResponse(
      428,
      "Send If-Match when updating, or If-None-Match: * when creating a notebook.",
    );
  }
  const validCondition =
    ifMatch === undefined
      ? ifNoneMatch === "*"
      : ifNoneMatch === undefined && /^"[^"\s,]+"$/.test(ifMatch);
  if (!validCondition) {
    return errorResponse(
      400,
      "Send exactly one write condition using the ETag from the last successful read or save.",
    );
  }
  if (typeof event.body !== "string")
    return errorResponse(400, "A notebook JSON body is required.");

  const bytes = Buffer.from(
    event.body,
    event.isBase64Encoded ? "base64" : "utf8",
  );
  if (bytes.length > maxNotebookBytes)
    return errorResponse(413, "The notebook exceeds 2 MiB.");

  try {
    const notebook = readNotebook(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes),
    );
    if (
      new Set(notebook.ideas.map(({ id }) => id)).size !== notebook.ideas.length
    ) {
      return errorResponse(400, "The notebook contains duplicate idea IDs.");
    }
  } catch (error) {
    return errorResponse(
      400,
      error instanceof Error ? error.message : "The notebook JSON is invalid.",
    );
  }

  try {
    // Preserve the validated bytes so the returned ETag describes the uploaded representation.
    const { ETag } = await s3.send(
      new PutObjectCommand({
        Bucket,
        Key,
        Body: bytes,
        ContentType: "application/json",
        IfMatch: ifMatch,
        IfNoneMatch: ifNoneMatch,
      }),
    );
    if (!ETag) throw new Error("S3 did not return the saved notebook ETag.");
    return response(ifMatch === undefined ? 201 : 204, undefined, {
      etag: ETag,
    });
  } catch (error) {
    if (error instanceof S3ServiceException) {
      const missingNotebook =
        error.name === "NoSuchKey" || error.name === "NotFound";
      if (
        error.$metadata.httpStatusCode === 412 ||
        (ifMatch && missingNotebook)
      ) {
        return errorResponse(
          412,
          "The notebook changed. Fetch the latest version before saving again.",
        );
      }
      if (error.name === "ConditionalRequestConflict") {
        return errorResponse(
          409,
          "Another request changed the notebook. Fetch the latest version before saving again.",
        );
      }
    }
    throw error;
  }
}

export async function handler(event: NotebookEvent) {
  if (event?.requestContext?.http?.method === "POST") return handleSession(event);
  const claims = event?.requestContext?.authorizer?.jwt?.claims;
  if (
    typeof claims?.sub !== "string" ||
    !claims.sub ||
    claims.token_use !== "access"
  ) {
    return errorResponse(401, "Sign in to access your notebook.");
  }

  const method = event.requestContext?.http?.method;
  if (method !== "GET" && method !== "PUT") {
    return errorResponse(405, "This endpoint supports GET and PUT.", {
      allow: "GET, PUT",
    });
  }

  try {
    const bucket = process.env.NOTEBOOK_BUCKET;
    if (!bucket) throw new Error("NOTEBOOK_BUCKET is missing.");
    const key = `notebooks/${encodeURIComponent(claims.sub)}.json`;
    return await (method === "GET"
      ? getNotebook(bucket, key)
      : saveNotebook(event, bucket, key));
  } catch (error) {
    console.error("Notebook storage request failed.", error);
    return errorResponse(
      500,
      "The notebook could not be accessed. Try again later.",
    );
  }
}
