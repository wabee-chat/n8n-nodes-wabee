import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { NodeOperationError, tryToParseDateTime } from 'n8n-workflow';
import { simplifyContact, simplifyTemplate } from './simplify';
import { parseTemplateId, templateValues } from './template';
import type { ApiPath } from './transport';
import { apiPath, retryKey, wabeeRequest, wabeeRequestAll } from './transport';

type Operation = (this: IExecuteFunctions, i: number) => Promise<IDataObject | IDataObject[]>;

const text = (ctx: IExecuteFunctions, name: string, i: number) =>
	String(ctx.getNodeParameter(name, i, '', { extractValue: true }) ?? '').trim();

const collection = (ctx: IExecuteFunctions, name: string, i: number) =>
	ctx.getNodeParameter(name, i, {}) as IDataObject;

/** Only the options that were filled in: an empty box means "not set", as it does in the editor. */
const filled = (values: IDataObject): IDataObject =>
	Object.fromEntries(
		Object.entries(values).filter(([, v]) => v !== undefined && v !== null && v !== ''),
	);

const tagList = (value: unknown): string[] =>
	(Array.isArray(value) ? value.map(String) : String(value ?? '').split(','))
		.map((tag) => tag.trim())
		.filter(Boolean);

const cut = (rows: unknown, ctx: IExecuteFunctions, i: number): IDataObject[] => {
	const all = rows as IDataObject[];
	return ctx.getNodeParameter('returnAll', i)
		? all
		: all.slice(0, ctx.getNodeParameter('limit', i) as number);
};

const limitOf = (ctx: IExecuteFunctions, i: number) =>
	ctx.getNodeParameter('returnAll', i) ? undefined : (ctx.getNodeParameter('limit', i) as number);

function templateToSend(ctx: IExecuteFunctions, i: number): IDataObject {
	const template = parseTemplateId(text(ctx, 'template', i));
	if (ctx.getNodeParameter('specifyValues', i) === 'json') {
		const raw = ctx.getNodeParameter('templateValuesJson', i);
		let values: unknown = raw;
		if (typeof raw === 'string') {
			try {
				values = JSON.parse(raw);
			} catch {
				throw new NodeOperationError(
					ctx.getNode(),
					"The JSON in 'Template Values (JSON)' can't be read",
					{ itemIndex: i, description: 'Check it for a missing comma, quote or bracket.' },
				);
			}
		}
		if (typeof values !== 'object' || values === null || Array.isArray(values)) {
			throw new NodeOperationError(
				ctx.getNode(),
				'\'Template Values (JSON)\' must be an object, such as { "variables": { "1": "Emma" } }',
				{ itemIndex: i },
			);
		}
		return { ...(values as IDataObject), ...template };
	}
	const mapped = ctx.getNodeParameter('templateValues.value', i, {}) as IDataObject | null;
	return { ...templateValues(mapped ?? {}), ...template };
}

/** POSTs something that reaches customers, in a way that a retry can't repeat. */
async function postOnce(
	ctx: IExecuteFunctions,
	i: number,
	path: ApiPath,
	body: IDataObject,
	ownKey: unknown,
): Promise<IDataObject> {
	return await wabeeRequest.call(ctx, 'POST', path, {
		body,
		idempotencyKey: String(ownKey ?? '').trim() || retryKey.call(ctx, i, body),
		itemIndex: i,
	});
}

/** Sends one message; `content` makes the part that differs from one kind to the next. */
const send = (
	content: (ctx: IExecuteFunctions, i: number, options: IDataObject) => IDataObject,
): Operation =>
	async function (i) {
		const { idempotencyKey, from, ...options } = filled(collection(this, 'options', i));
		const body = {
			to: text(this, 'to', i),
			...content(this, i, options),
			...(from ? { from } : {}),
		};
		return await postOnce(this, i, apiPath`/messages`, body, idempotencyKey);
	};

const updateChat = (change: (ctx: IExecuteFunctions, i: number) => IDataObject): Operation =>
	async function (i) {
		return await wabeeRequest.call(this, 'POST', apiPath`/chats/${text(this, 'phone', i)}`, {
			body: { ...change(this, i), ...filled(collection(this, 'options', i)) },
			itemIndex: i,
		});
	};

const contactOut = (ctx: IExecuteFunctions, contact: unknown, i: number) =>
	ctx.getNodeParameter('simplify', i, true)
		? simplifyContact(contact as IDataObject)
		: (contact as IDataObject);

const message: Record<string, Operation> = {
	sendTemplate: send((ctx, i, { name }) => ({
		template: templateToSend(ctx, i),
		...(name ? { name } : {}),
	})),

	sendText: send((ctx, i) => ({ text: ctx.getNodeParameter('text', i) as string })),

	sendFile: send((ctx, i, options) => ({
		media: { url: text(ctx, 'fileUrl', i), ...options },
	})),

	sendButtons: send((ctx, i) => ({
		text: ctx.getNodeParameter('text', i) as string,
		buttons: (ctx.getNodeParameter('buttons.button', i, []) as Array<{ title: string }>).map((b) =>
			String(b.title),
		),
	})),

	sendList: send((ctx, i, { button }) => ({
		text: ctx.getNodeParameter('text', i) as string,
		list: {
			...(button ? { button } : {}),
			rows: (ctx.getNodeParameter('choices.choice', i, []) as IDataObject[]).map(filled),
		},
	})),

	sendForm: send((ctx, i, options) => ({
		form: { id: text(ctx, 'form', i), ...(options.button ? { button: options.button } : {}) },
		...(options.text ? { text: options.text } : {}),
	})),

	async get(i) {
		const id = text(this, 'messageId', i);
		const answer = await wabeeRequest.call(this, 'GET', apiPath`/messages/${id}`, {
			itemIndex: i,
		});
		return answer.message as IDataObject;
	},
};

const contact: Record<string, Operation> = {
	async upsert(i) {
		const { customFields, tags, removeTags, ...fields } = filled(
			collection(this, 'additionalFields', i),
		);
		const custom = ((customFields as IDataObject | undefined)?.field ?? []) as Array<{
			key: string;
			value: unknown;
		}>;
		const add = tagList(tags);
		const remove = tagList(removeTags);
		const answer = await wabeeRequest.call(this, 'POST', apiPath`/contacts`, {
			body: {
				phone: text(this, 'phone', i),
				...fields,
				...(add.length ? { tags: add } : {}),
				...(remove.length ? { removeTags: remove } : {}),
				...(custom.length
					? {
							attributes: Object.fromEntries(
								custom.filter((f) => f.key).map((f) => [f.key, f.value === '' ? null : f.value]),
							) as IDataObject,
						}
					: {}),
			},
			itemIndex: i,
		});
		return { created: answer.created, ...contactOut(this, answer.contact, i) };
	},

	async get(i) {
		const answer = await wabeeRequest.call(
			this,
			'GET',
			apiPath`/contacts/${text(this, 'phone', i)}`,
			{ itemIndex: i },
		);
		return contactOut(this, answer.contact, i);
	},

	async getAll(i) {
		const filterBy = this.getNodeParameter('filterBy', i) as string;
		const newestFirst =
			['none', 'tag'].includes(filterBy) && collection(this, 'options', i).newestFirst;
		const contacts = await wabeeRequestAll.call(this, apiPath`/contacts`, 'contacts', {
			qs: {
				...(filterBy === 'none' ? {} : { [filterBy]: text(this, filterBy, i) }),
				...(newestFirst ? { sort: 'newest' } : {}),
			},
			limit: limitOf(this, i),
			itemIndex: i,
		});
		return contacts.map((c) => contactOut(this, c, i));
	},

	async delete(i) {
		return await wabeeRequest.call(this, 'DELETE', apiPath`/contacts/${text(this, 'phone', i)}`, {
			itemIndex: i,
		});
	},

	async removeTag(i) {
		const answer = await wabeeRequest.call(
			this,
			'DELETE',
			apiPath`/contacts/${text(this, 'phone', i)}/tags/${text(this, 'tag', i)}`,
			{ itemIndex: i },
		);
		return contactOut(this, answer.contact, i);
	},
};

const chat: Record<string, Operation> = {
	assign: updateChat((ctx, i) => ({ assignTo: text(ctx, 'assignTo', i) })),
	unassign: updateChat(() => ({ assignTo: null })),
	close: updateChat(() => ({ status: 'closed' })),
	reopen: updateChat(() => ({ status: 'open' })),

	async getMessages(i) {
		const answer = await wabeeRequest.call(
			this,
			'GET',
			apiPath`/contacts/${text(this, 'phone', i)}/messages`,
			{
				qs: {
					limit: this.getNodeParameter('limit', i) as number,
					...filled(collection(this, 'options', i)),
				},
				itemIndex: i,
			},
		);
		return (answer.messages as IDataObject[]).map((m) => ({ ...m, chatId: answer.chatId }));
	},
};

const campaign: Record<string, Operation> = {
	async create(i) {
		const { idempotencyKey, from, sendAt, excludeTags, includeUnknownOptIn } = filled(
			collection(this, 'options', i),
		);
		const sendTo = this.getNodeParameter('sendTo', i) as string;
		const audience: IDataObject = {};
		if (sendTo === 'tags') {
			audience.tags = tagList(this.getNodeParameter('tags', i));
			// Wabee reads "no tags" as "everyone", which is never what an empty expression meant.
			if (!(audience.tags as string[]).length) {
				throw new NodeOperationError(this.getNode(), "'Tag Names or IDs' is empty", {
					itemIndex: i,
					description: "Pick at least one tag, or set 'Send To' to Everyone.",
				});
			}
		}
		if (sendTo === 'segment') {
			audience.segmentId = text(this, 'segment', i);
			if (!audience.segmentId) {
				throw new NodeOperationError(this.getNode(), "'Segment' is empty", {
					itemIndex: i,
					description: "Pick a segment, or set 'Send To' to Everyone.",
				});
			}
		}
		const exclude = tagList(excludeTags);
		if (exclude.length) audience.excludeTags = exclude;
		if (includeUnknownOptIn) audience.includeUnknownOptIn = true;

		const body: IDataObject = {
			name: text(this, 'name', i),
			template: templateToSend(this, i),
			audience,
			...(sendAt ? { sendAt: tryToParseDateTime(sendAt, this.getTimezone()).toUTC().toISO() } : {}),
			...(from ? { from } : {}),
		};
		const answer = await postOnce(this, i, apiPath`/campaigns`, body, idempotencyKey);
		return answer.campaign as IDataObject;
	},

	async get(i) {
		const id = text(this, 'campaign', i);
		const answer = await wabeeRequest.call(this, 'GET', apiPath`/campaigns/${id}`, {
			itemIndex: i,
		});
		return answer.campaign as IDataObject;
	},

	async getAll(i) {
		return await wabeeRequestAll.call(this, apiPath`/campaigns`, 'campaigns', {
			limit: limitOf(this, i),
			itemIndex: i,
		});
	},

	async cancel(i) {
		const id = text(this, 'campaign', i);
		const answer = await wabeeRequest.call(this, 'POST', apiPath`/campaigns/${id}/cancel`, {
			itemIndex: i,
		});
		return answer.campaign as IDataObject;
	},
};

const sequence: Record<string, Operation> = {
	async addContact(i) {
		return await wabeeRequest.call(
			this,
			'POST',
			apiPath`/sequences/${text(this, 'sequence', i)}/enroll`,
			{ body: { phone: text(this, 'phone', i) }, itemIndex: i },
		);
	},

	async removeContact(i) {
		return await wabeeRequest.call(
			this,
			'DELETE',
			apiPath`/sequences/${text(this, 'sequence', i)}/enrollments/${text(this, 'phone', i)}`,
			{ itemIndex: i },
		);
	},

	async getAll(i) {
		const answer = await wabeeRequest.call(this, 'GET', apiPath`/sequences`, { itemIndex: i });
		return cut(answer.sequences, this, i);
	},
};

const template: Record<string, Operation> = {
	async getAll(i) {
		const answer = await wabeeRequest.call(this, 'GET', apiPath`/templates`, { itemIndex: i });
		const rows = cut(answer.templates, this, i);
		return this.getNodeParameter('simplify', i) ? rows.map(simplifyTemplate) : rows;
	},
};

const form: Record<string, Operation> = {
	async getAll(i) {
		const answer = await wabeeRequest.call(this, 'GET', apiPath`/forms`, { itemIndex: i });
		return cut(answer.forms, this, i);
	},
};

export const operations: Record<string, Record<string, Operation>> = {
	campaign,
	chat,
	contact,
	form,
	message,
	sequence,
	template,
};
