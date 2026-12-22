// Runs on the built package: `npm test` builds it first.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const { Wabee } = require('../dist/nodes/Wabee/Wabee.node.js');
const { WabeeTrigger } = require('../dist/nodes/WabeeTrigger/WabeeTrigger.node.js');
const { isFromWabee } = require('../dist/nodes/WabeeTrigger/signature.js');
const {
	fieldId,
	parseTemplateId,
	templateValues,
} = require('../dist/nodes/Wabee/shared/template.js');

const NODE = {
	id: 'n1',
	name: 'Wabee',
	type: 'wabee',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

/** A stand-in for n8n's context: `params` as the editor saves them, `answer` as Wabee's reply to each request. */
function context(params, answer = () => ({ id: 'wamid.1' }), more = {}) {
	const requests = [];
	const ctx = {
		requests,
		getInputData: () => [{ json: {} }],
		getNode: () => NODE,
		getInstanceId: () => 'instance',
		getExecutionId: () => more.executionId ?? '7',
		getWorkflow: () => ({ id: 'w1', name: 'Orders' }),
		getTimezone: () => 'Asia/Kolkata',
		evaluateExpression: () => 0,
		continueOnFail: () => more.continueOnFail ?? false,
		getNodeParameter: (name, _i, fallback) => {
			const value = name.split('.').reduce((v, key) => v?.[key], params);
			return value === undefined ? fallback : value;
		},
		helpers: {
			httpRequestWithAuthentication: async function (_credential, options) {
				requests.push({ ...options, url: String(options.url) });
				return await answer(options, requests.length);
			},
		},
	};
	return ctx;
}

const run = async (params, answer, more) => {
	const ctx = context(params, answer, more);
	const [out] = await new Wabee().execute.call(ctx);
	return { out: out.map((o) => o.json), requests: ctx.requests };
};

const failWith = (status, error) => () => {
	throw Object.assign(new Error(`Request failed with status code ${status}`), {
		response: { status, data: { error } },
	});
};

describe('messages', () => {
	const template = {
		resource: 'message',
		operation: 'sendTemplate',
		to: '+14155550123',
		template: 'festive_offer:en',
		specifyValues: 'fields',
		templateValues: {
			value: {
				variables__first_name: 'Emma',
				headerMediaUrl: 'https://example.com/a.jpg',
				buttons__1: 'sale',
			},
		},
		options: { from: '111' },
	};

	it('puts the template values where the API expects them', async () => {
		const { requests } = await run(template);
		assert.equal(requests[0].url, 'https://api.wabee.chat/v1/messages');
		assert.deepEqual(requests[0].body, {
			to: '+14155550123',
			template: {
				variables: { first_name: 'Emma' },
				headerMediaUrl: 'https://example.com/a.jpg',
				buttons: { 1: 'sale' },
				name: 'festive_offer',
				language: 'en',
			},
			from: '111',
		});
	});

	it('takes the values as JSON, and says so when it cannot be read', async () => {
		const json = {
			...template,
			specifyValues: 'json',
			templateValuesJson: '{"variables":["Emma"]}',
		};
		assert.deepEqual((await run(json)).requests[0].body.template, {
			variables: ['Emma'],
			name: 'festive_offer',
			language: 'en',
		});
		await assert.rejects(run({ ...json, templateValuesJson: '{oops' }), /can't be read/);
		await assert.rejects(run({ ...json, templateValuesJson: '[1]' }), /must be an object/);
	});

	it('uses one key for every try of an item, and another for a new run or other words', async () => {
		const key = async (params, more) =>
			(await run(params, undefined, more)).requests[0].headers['Idempotency-Key'];
		const first = await key(template);
		assert.match(first, /^n8n-[0-9a-f]{64}$/);
		assert.equal(await key(template), first);
		assert.notEqual(await key(template, { executionId: '8' }), first);
		assert.notEqual(await key({ ...template, to: '+14155550124' }), first);
		const own = { ...template, options: { idempotencyKey: 'order-1' } };
		assert.equal(await key(own), 'order-1');
		assert.equal('idempotencyKey' in (await run(own)).requests[0].body, false);
	});

	it('sends buttons, lists, files and forms in the shape the API takes', async () => {
		const body = async (params) =>
			(await run({ resource: 'message', to: '1', options: {}, ...params })).requests[0].body;
		assert.deepEqual(
			await body({
				operation: 'sendButtons',
				text: 'Ok?',
				buttons: { button: [{ title: 'Yes' }] },
			}),
			{ to: '1', text: 'Ok?', buttons: ['Yes'] },
		);
		assert.deepEqual(
			await body({
				operation: 'sendList',
				text: 'When?',
				choices: { choice: [{ title: 'Morning', description: '' }] },
				options: { button: 'Pick' },
			}),
			{ to: '1', text: 'When?', list: { button: 'Pick', rows: [{ title: 'Morning' }] } },
		);
		assert.deepEqual(
			await body({
				operation: 'sendFile',
				fileUrl: 'https://x.example/a',
				options: { type: 'image' },
			}),
			{ to: '1', media: { url: 'https://x.example/a', type: 'image' } },
		);
		assert.deepEqual(
			await body({ operation: 'sendForm', form: 'f1', options: { text: 'Hi', button: 'Go' } }),
			{ to: '1', form: { id: 'f1', button: 'Go' }, text: 'Hi' },
		);
	});

	it("shows Wabee's own words when something is refused, or passes them on", async () => {
		const closed = failWith(409, 'The 24-hour reply window is closed. Send a template instead.');
		const params = { resource: 'message', operation: 'sendText', to: '1', text: 'Hi', options: {} };
		await assert.rejects(run(params, closed), (e) => {
			assert.equal(e.name, 'NodeApiError');
			assert.equal(e.message, 'The 24-hour reply window is closed. Send a template instead.');
			assert.equal(e.httpCode, '409');
			return true;
		});
		const { out } = await run(params, closed, { continueOnFail: true });
		assert.deepEqual(out, [
			{ error: 'The 24-hour reply window is closed. Send a template instead.' },
		]);
	});
});

describe('contacts', () => {
	it('saves only what was filled in, and clears a custom field left empty', async () => {
		const { out, requests } = await run(
			{
				resource: 'contact',
				operation: 'upsert',
				phone: '+14155550123',
				simplify: true,
				additionalFields: {
					name: 'Emma',
					email: '',
					tags: 'vip, spring sale,',
					customFields: {
						field: [
							{ key: 'city', value: 'Austin' },
							{ key: 'plan', value: '' },
						],
					},
				},
			},
			() => ({ id: '1', created: true, contact: { id: '1', name: 'Emma', country: 'US' } }),
		);
		assert.deepEqual(requests[0].body, {
			phone: '+14155550123',
			name: 'Emma',
			tags: ['vip', 'spring sale'],
			attributes: { city: 'Austin', plan: null },
		});
		assert.deepEqual(out, [{ created: true, id: '1', name: 'Emma' }]);
	});

	it('follows the pages until there are enough', async () => {
		const pages = (options) => {
			const from = Number(options.qs.after ?? 0);
			const contacts = Array.from({ length: options.qs.limit }, (_, k) => ({
				id: String(from + k),
			}));
			return { contacts, next: from < 200 ? String(from + options.qs.limit) : null };
		};
		const params = {
			resource: 'contact',
			operation: 'getAll',
			filterBy: 'tag',
			tag: 'vip',
			simplify: true,
			options: { newestFirst: true },
		};
		const some = await run({ ...params, returnAll: false, limit: 120 }, pages);
		assert.equal(some.out.length, 120);
		assert.deepEqual(
			some.requests.map((r) => r.qs),
			[
				{ tag: 'vip', sort: 'newest', limit: 100 },
				{ tag: 'vip', sort: 'newest', limit: 20, after: '100' },
			],
		);
		assert.equal((await run({ ...params, returnAll: true }, pages)).out.length, 300);
	});

	it('keeps what people type inside its own part of the address', async () => {
		const params = {
			resource: 'contact',
			operation: 'removeTag',
			phone: '+14155550123',
			tag: 'a b/c?d',
			simplify: true,
		};
		const { requests } = await run(params, () => ({ contact: {} }));
		assert.equal(
			requests[0].url,
			'https://api.wabee.chat/v1/contacts/%2B14155550123/tags/a%20b%2Fc%3Fd',
		);
		await assert.rejects(run({ ...params, tag: '..' }), /isn't a valid ID/);
		await assert.rejects(run({ ...params, phone: ' ' }), /is empty/);
		const deep = await run({ ...params, tag: '../../campaigns' }, () => ({ contact: {} }));
		assert.match(new URL(deep.requests[0].url).pathname, /\/tags\/\.\.%2F\.\.%2Fcampaigns$/);
	});
});

describe('campaigns', () => {
	const params = {
		resource: 'campaign',
		operation: 'create',
		name: 'Spring sale',
		template: 'hello:en',
		specifyValues: 'fields',
		sendTo: 'tags',
		tags: ['vip'],
		options: { sendAt: '2026-12-24T09:00:00' },
	};

	it("reads the time in the workflow's time zone", async () => {
		const { requests } = await run(params, () => ({ campaign: { id: 'c1' } }));
		assert.equal(requests[0].body.sendAt, '2026-12-24T03:30:00.000Z');
		assert.deepEqual(requests[0].body.audience, { tags: ['vip'] });
	});

	it('never turns an empty tag or segment into everyone', async () => {
		await assert.rejects(run({ ...params, tags: [] }), /'Tag Names or IDs' is empty/);
		await assert.rejects(run({ ...params, tags: '' }), /'Tag Names or IDs' is empty/);
		await assert.rejects(run({ ...params, sendTo: 'segment', segment: '' }), /'Segment' is empty/);
	});
});

describe('template names and values', () => {
	it('go there and back', () => {
		assert.deepEqual(parseTemplateId('order_shipped:en_US'), {
			name: 'order_shipped',
			language: 'en_US',
		});
		assert.deepEqual(parseTemplateId(' order_shipped '), { name: 'order_shipped' });
		const id = fieldId({ in: 'variables', key: 'a__b', label: '' });
		assert.deepEqual(templateValues({ [id]: 'x', header: 'H', headerMediaUrl: null }), {
			variables: { a__b: 'x' },
			header: 'H',
		});
	});
});

describe('trigger', () => {
	const SECRET = 'top-secret';
	const URL_ = 'https://n8n.example/webhook/1';
	const sign = (body, secret = SECRET, at = Math.floor(Date.now() / 1000)) =>
		`t=${at},v1=${createHmac('sha256', secret).update(`${at}.${body}`).digest('hex')}`;

	it('checks who sent the request', () => {
		const now = 1796204467000;
		const at = now / 1000;
		assert.equal(isFromWabee(sign('{}', SECRET, at), '{}', SECRET, now), true);
		assert.equal(isFromWabee(sign('{}', SECRET, at), Buffer.from('{}'), SECRET, now), true);
		assert.equal(isFromWabee(sign('{}', SECRET, at), '{ }', SECRET, now), false);
		assert.equal(isFromWabee(sign('{}', 'other', at), '{}', SECRET, now), false);
		assert.equal(isFromWabee(sign('{}', SECRET, at - 301), '{}', SECRET, now), false);
		assert.equal(isFromWabee(undefined, '{}', SECRET, now), false);
		assert.equal(isFromWabee('t=,v1=', '{}', SECRET, now), false);
		// For a day after a new secret, both the old and the new one sign.
		const [t, v1] = sign('{}', SECRET, at).split(',');
		assert.equal(isFromWabee(`${t},v1=${'0'.repeat(64)},${v1}`, '{}', SECRET, now), true);
	});

	async function receive(event, params, { header, data } = {}) {
		const body = JSON.stringify(event);
		let status;
		const response = {
			status: (s) => ((status = s), response),
			send: () => response,
			end: () => {},
		};
		const result = await new WabeeTrigger().webhook.call({
			getNodeWebhookUrl: () => URL_,
			getWorkflowStaticData: () => data ?? { [`webhook ${URL_}`]: { id: 'h1', secret: SECRET } },
			getRequestObject: () => ({ rawBody: Buffer.from(body) }),
			getResponseObject: () => response,
			getHeaderData: () => ({ 'x-wabee-signature-v2': header ?? sign(body) }),
			getBodyData: () => event,
			getNodeParameter: (name) => params[name],
			helpers: { returnJsonArray: (d) => [{ json: d }] },
		});
		return { result, status };
	}

	it('starts for the picked events only', async () => {
		const received = { event: 'message.received', data: { text: 'Hi' } };
		const only = { events: ['message.received'] };
		assert.deepEqual((await receive(received, only)).result.workflowData, [[{ json: received }]]);
		assert.deepEqual((await receive({ event: 'webhook.test' }, only)).result, {
			webhookResponse: 'OK',
		});
		const statuses = { events: ['message.status'], statuses: ['failed'] };
		const status = (s) => ({ event: 'message.status', data: { status: s } });
		assert.ok((await receive(status('failed'), statuses)).result.workflowData);
		assert.equal((await receive(status('read'), statuses)).result.workflowData, undefined);
	});

	it('knows the secret of the webhook it is being tested with', async () => {
		// n8n gives the live address in webhook() even for a test, with both webhooks remembered.
		const data = {
			[`webhook ${URL_}`]: { id: 'h1', secret: 'live-secret' },
			'webhook https://n8n.example/webhook-test/1': { id: 'h2', secret: SECRET },
		};
		const event = { event: 'message.received' };
		const { result } = await receive(event, { events: ['message.received'] }, { data });
		assert.deepEqual(result.workflowData, [[{ json: event }]]);
	});

	it('refuses a request that Wabee did not sign', async () => {
		const event = { event: 'message.received' };
		const params = { events: ['message.received'] };
		for (const more of [{ header: 'nonsense' }, { header: sign('{}') }, { data: {} }]) {
			const { result, status } = await receive(event, params, more);
			assert.deepEqual(result, { noWebhookResponse: true });
			assert.equal(status, 401);
		}
	});

	/** Wabee's side of the webhooks, and n8n's memory of its own. */
	function account(hooks, data = {}, events = ['message.received'], url = URL_) {
		const ctx = {
			...context({}, (options) => {
				const id = String(options.url).split('/webhooks/')[1];
				if (options.method === 'GET') return { webhooks: [...hooks] };
				if (options.method === 'DELETE') {
					const at = hooks.findIndex((h) => h.id === id);
					if (at === -1) return failWith(404, 'Webhook not found.')();
					hooks.splice(at, 1);
					return { deleted: true };
				}
				const hook = { id: 'new', enabled: true, secretRotatedAt: null, ...options.body };
				hooks.push(hook);
				return { webhook: { ...hook, secret: 's' } };
			}),
			getNodeWebhookUrl: () => url,
			getWorkflowStaticData: () => data,
			getNodeParameter: () => events,
		};
		const methods = new WabeeTrigger().webhookMethods.default;
		return { hooks, data, call: (name) => methods[name].call(ctx) };
	}
	const mine = {
		id: 'h1',
		url: URL_,
		events: ['message.received'],
		enabled: true,
		secretRotatedAt: null,
	};
	const other = {
		id: 'h2',
		url: 'https://n8n.example/webhook/2',
		events: ['message.received'],
		enabled: true,
	};
	const memory = () => ({
		[`webhook ${URL_}`]: { id: 'h1', secret: SECRET, secretRotatedAt: null },
	});

	it('adds a webhook named after the workflow, and deletes it', async () => {
		const a = account([other]);
		assert.equal(await a.call('checkExists'), false);
		assert.equal(await a.call('create'), true);
		assert.equal(a.hooks[1].name, 'n8n: Orders');
		assert.equal(await a.call('checkExists'), true);
		assert.equal(await a.call('delete'), true);
		assert.deepEqual(a.hooks, [other]);
		assert.deepEqual(a.data, {});
	});

	it('keeps a webhook that is still right, and replaces one that is not', async () => {
		assert.equal(await account([mine], memory()).call('checkExists'), true);
		for (const changed of [
			{ ...mine, enabled: false },
			{ ...mine, events: ['chat.closed'] },
			{ ...mine, secretRotatedAt: '2026-12-22T10:00:00.000Z' },
			{ ...mine, id: 'h9' },
		]) {
			const a = account([changed, other], memory());
			assert.equal(await a.call('checkExists'), false);
			assert.deepEqual(a.hooks, [other]);
		}
	});

	it('is fine with a webhook someone already deleted, and asks for a public address', async () => {
		assert.equal(await account([], memory()).call('delete'), true);
		await assert.rejects(
			account([], {}, undefined, 'http://localhost:5678/webhook/1').call('create'),
			/public https/,
		);
	});
});
