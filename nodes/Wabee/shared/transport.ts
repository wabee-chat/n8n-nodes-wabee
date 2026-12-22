import { createHash } from 'crypto';
import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, UserError } from 'n8n-workflow';

/**
 * A path in Wabee's API, with each value kept inside its own part of it. n8n-workflow has a helper for this
 * (requestPath), but older n8n releases don't, and this package should work on those too.
 */
export class ApiPath {
	constructor(readonly value: string) {}
}

export function apiPath(strings: TemplateStringsArray, ...values: string[]): ApiPath {
	return new ApiPath(
		strings.reduce((path, part, i) => {
			const value = values[i - 1];
			// "." and ".." would be read as "this folder" and "the one above", whatever they're encoded as.
			if (!value || /^\.{1,2}$/.test(value)) {
				throw new UserError(
					value ? `'${value}' isn't a valid ID` : 'A phone number, ID or tag is empty',
				);
			}
			return path + encodeURIComponent(value) + part;
		}),
	);
}

type Context = IExecuteFunctions | IHookFunctions | ILoadOptionsFunctions;

interface RequestOptions {
	body?: IDataObject;
	qs?: IDataObject;
	idempotencyKey?: string;
	itemIndex?: number;
}

interface FailedRequest {
	message?: string;
	httpCode?: string | number | null;
	context?: { data?: unknown };
	response?: { status?: number; data?: unknown };
}

/** Wabee answers `{"error": "what went wrong, in words"}`. Those words help more than "Bad request". */
export function apiErrorOf(error: unknown): { message?: string; httpCode?: string } {
	const failed = error as FailedRequest;
	const data = (failed.context?.data ?? failed.response?.data) as { error?: unknown } | undefined;
	const status = failed.httpCode ?? failed.response?.status;
	return {
		message: typeof data?.error === 'string' && data.error ? data.error : undefined,
		httpCode: status ? String(status) : undefined,
	};
}

export async function wabeeRequest(
	this: Context,
	method: IHttpRequestMethods,
	path: ApiPath,
	{ body, qs, idempotencyKey, itemIndex }: RequestOptions = {},
): Promise<IDataObject> {
	const options: IHttpRequestOptions = {
		method,
		url: `https://api.wabee.chat/v1${path.value}`,
		json: true,
		...(qs ? { qs } : {}),
		...(body ? { body } : {}),
		...(idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : {}),
	};
	try {
		return (await this.helpers.httpRequestWithAuthentication.call(
			this,
			'wabeeApi',
			options,
		)) as IDataObject;
	} catch (error) {
		const { message, httpCode } = apiErrorOf(error);
		// Without an answer from Wabee (no connection, a timeout) n8n's own words are the best there are.
		if (!message) throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex });
		throw new NodeApiError(this.getNode(), { message, httpCode } as JsonObject, {
			message,
			httpCode,
			itemIndex,
		});
	}
}

/** Every page of a list, or as many rows as `limit` asks for. */
export async function wabeeRequestAll(
	this: Context,
	path: ApiPath,
	key: string,
	{ qs = {}, limit, itemIndex }: { qs?: IDataObject; limit?: number; itemIndex?: number },
): Promise<IDataObject[]> {
	const rows: IDataObject[] = [];
	let after: string | undefined;
	do {
		const pageSize = limit === undefined ? 100 : Math.min(100, limit - rows.length);
		const page = await wabeeRequest.call(this, 'GET', path, {
			qs: { ...qs, limit: pageSize, ...(after ? { after } : {}) },
			itemIndex,
		});
		rows.push(...((page[key] as IDataObject[] | undefined) ?? []));
		after = (page.next as string | null | undefined) ?? undefined;
	} while (after && (limit === undefined || rows.length < limit));
	return rows;
}

/**
 * The same for every try of one item in one run, so "Retry On Fail" can't message a customer twice when Wabee sent
 * the message but its answer got lost. A new run, item or body gets a new key.
 */
export function retryKey(this: IExecuteFunctions, itemIndex: number, body: IDataObject): string {
	const run = [
		this.getInstanceId(),
		this.getWorkflow().id,
		this.getExecutionId(),
		this.getNode().id,
		this.evaluateExpression('{{ $runIndex }}', itemIndex),
		itemIndex,
		body,
	];
	return `n8n-${createHash('sha256').update(JSON.stringify(run)).digest('hex')}`;
}
