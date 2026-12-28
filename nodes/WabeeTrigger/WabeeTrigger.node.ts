import type {
	IDataObject,
	IHookFunctions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { apiErrorOf, apiPath, wabeeRequest } from '../Wabee/shared/transport';
import { isFromWabee } from './signature';

interface Webhook {
	id: string;
	url: string;
	events: string[];
	enabled: boolean;
	secretRotatedAt?: string | null;
}

interface Registered extends IDataObject {
	id: string;
	secret: string;
	secretRotatedAt: string | null;
}

/** The test and the live address each have a webhook of their own in Wabee, so testing never touches the live one. */
const slot = (url: string) => `webhook ${url}`;

async function deleteWebhook(this: IHookFunctions, id: string): Promise<void> {
	try {
		await wabeeRequest.call(this, 'DELETE', apiPath`/webhooks/${id}`);
	} catch (error) {
		// Someone already deleted it in Wabee: that's what was wanted.
		if (apiErrorOf(error).httpCode !== '404') {
			throw new NodeApiError(this.getNode(), error as JsonObject);
		}
	}
}

export class WabeeTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Wabee Trigger',
		name: 'wabeeTrigger',
		icon: { light: 'file:../../icons/wabee.svg', dark: 'file:../../icons/wabee.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description:
			'Starts the workflow when a customer writes on WhatsApp, or something else happens in Wabee',
		defaults: { name: 'Wabee Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'wabeeApi', required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				responseData: 'noData',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName:
					'Needs the Starter plan or higher in Wabee. After you start listening, wait 30 seconds before you try it out.',
				name: 'notice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				required: true,
				default: ['message.received'],
				description: 'What starts the workflow. Each event is one execution.',
				options: [
					{
						name: 'Campaign Finished',
						value: 'campaign.finished',
						description: 'A campaign finished sending',
					},
					{
						name: 'Chat Assigned',
						value: 'chat.assigned',
						description: 'A chat was assigned to someone on the team, or unassigned',
					},
					{
						name: 'Chat Closed',
						value: 'chat.closed',
						description: 'A chat was closed by the team, a chatbot or the API',
					},
					{
						name: 'Chat Needs a Reply',
						value: 'chat.needs_reply',
						description: 'A chatbot or the AI agent handed a chat over, or a customer is waiting',
					},
					{
						name: 'Contact Opted Back In',
						value: 'contact.opted_in',
						description: 'A customer sent an opt-in word such as START',
					},
					{
						name: 'Contact Opted Out',
						value: 'contact.opted_out',
						description: 'A customer sent an opt-out word such as STOP',
					},
					{
						name: 'Link Clicked',
						value: 'link.clicked',
						description: 'A contact clicked a tracked link you sent them',
					},
					{
						name: 'Message Received',
						value: 'message.received',
						description: 'A customer sent a message to one of your WhatsApp numbers',
					},
					{
						name: 'Message Status Changed',
						value: 'message.status',
						description: 'A message you sent was sent, delivered, read or failed',
					},
					{
						name: 'New Contact',
						value: 'contact.created',
						description: 'A contact was added, in any way',
					},
					{
						name: 'Sequence Finished',
						value: 'sequence.finished',
						description: 'A contact was sent the last message of a sequence',
					},
					{
						name: 'Template Status Changed',
						value: 'template.status',
						description: 'Meta approved, rejected, paused or disabled a template',
					},
					{
						name: 'WhatsApp Form Submitted',
						value: 'form.submitted',
						description: 'A customer filled in one of your WhatsApp forms',
					},
				],
			},
			{
				displayName: 'Message Statuses',
				name: 'statuses',
				type: 'multiOptions',
				required: true,
				default: ['delivered', 'read', 'failed'],
				description:
					'Which statuses start the workflow. One message can have three, so pick only what you need.',
				displayOptions: { show: { events: ['message.status'] } },
				options: [
					{ name: 'Delivered', value: 'delivered' },
					{ name: 'Failed', value: 'failed' },
					{ name: 'Read', value: 'read' },
					{ name: 'Sent', value: 'sent' },
				],
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const url = this.getNodeWebhookUrl('default') as string;
				const wanted = this.getNodeParameter('events') as string[];
				const known = this.getWorkflowStaticData('node')[slot(url)] as Registered | undefined;
				const { webhooks } = (await wabeeRequest.call(this, 'GET', apiPath`/webhooks`)) as {
					webhooks: Webhook[];
				};
				let exists = false;
				for (const hook of webhooks.filter((w) => w.url === url)) {
					const usable =
						!exists &&
						hook.id === known?.id &&
						hook.enabled &&
						// With a new secret, the signatures no longer match the one kept here.
						(hook.secretRotatedAt ?? null) === known.secretRotatedAt &&
						hook.events.length === wanted.length &&
						wanted.every((event) => hook.events.includes(event));
					if (usable) exists = true;
					// The address is this node's own, so nothing else needs it. A leftover would start every run twice.
					else await deleteWebhook.call(this, hook.id);
				}
				return exists;
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const url = this.getNodeWebhookUrl('default') as string;
				if (!url.startsWith('https://')) {
					throw new NodeOperationError(
						this.getNode(),
						'Wabee can only reach n8n at a public https:// address',
						{
							description: `This n8n gave ${url}. Set its public address with WEBHOOK_URL, or use a tunnel while you test.`,
						},
					);
				}
				const events = this.getNodeParameter('events') as string[];
				const name = `n8n: ${this.getWorkflow().name ?? 'workflow'}`.slice(0, 80);
				const { webhook } = (await wabeeRequest.call(this, 'POST', apiPath`/webhooks`, {
					body: { url, events, name },
				})) as { webhook: Webhook & { secret: string } };
				const registered: Registered = {
					id: webhook.id,
					secret: webhook.secret,
					secretRotatedAt: webhook.secretRotatedAt ?? null,
				};
				this.getWorkflowStaticData('node')[slot(url)] = registered;
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const url = this.getNodeWebhookUrl('default') as string;
				const data = this.getWorkflowStaticData('node');
				const known = data[slot(url)] as Registered | undefined;
				if (known) await deleteWebhook.call(this, known.id);
				delete data[slot(url)];
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		// While testing, n8n still gives the live address here, so the address can't tell which secret to use. Both are
		// this node's own.
		const registered = Object.values(this.getWorkflowStaticData('node')) as Registered[];
		const header = this.getHeaderData()['x-wabee-signature-v2'];
		const signature = Array.isArray(header) ? header[0] : header;
		const rawBody = this.getRequestObject().rawBody ?? '';
		if (!registered.some(({ secret }) => isFromWabee(signature, rawBody, secret))) {
			const response = this.getResponseObject();
			response.status(401).send('The signature is missing or wrong').end();
			return { noWebhookResponse: true };
		}

		const event = this.getBodyData();
		const events = this.getNodeParameter('events') as string[];
		// "Send test event" in Wabee checks the connection. It isn't something that happened, so nothing runs.
		if (!events.includes(String(event.event))) return { webhookResponse: 'OK' };
		if (event.event === 'message.status') {
			const statuses = this.getNodeParameter('statuses') as string[];
			const status = String((event.data as IDataObject | undefined)?.status);
			if (!statuses.includes(status)) return { webhookResponse: 'OK' };
		}
		return { workflowData: [this.helpers.returnJsonArray(event)] };
	}
}
