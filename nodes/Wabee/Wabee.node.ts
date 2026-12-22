import type {
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { campaignDescription } from './descriptions/campaign';
import { chatDescription } from './descriptions/chat';
import { contactDescription } from './descriptions/contact';
import { formDescription } from './descriptions/form';
import { messageDescription } from './descriptions/message';
import { sequenceDescription } from './descriptions/sequence';
import { templateDescription } from './descriptions/template';
import { listSearch, loadOptions, resourceMapping } from './methods';
import { operations } from './shared/operations';

/**
 * Programmatic rather than declarative: messages and campaigns carry a key that stops a retry from sending twice,
 * and template values are put together from a form that depends on the template.
 */
export class Wabee implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Wabee',
		name: 'wabee',
		icon: { light: 'file:../../icons/wabee.svg', dark: 'file:../../icons/wabee.svg' },
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Send WhatsApp messages and manage contacts, chats and campaigns in Wabee',
		defaults: { name: 'Wabee' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'wabeeApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Campaign', value: 'campaign' },
					{ name: 'Chat', value: 'chat' },
					{ name: 'Contact', value: 'contact' },
					{ name: 'Form', value: 'form' },
					{ name: 'Message', value: 'message' },
					{ name: 'Sequence', value: 'sequence' },
					{ name: 'Template', value: 'template' },
				],
				default: 'message',
			},
			...campaignDescription,
			...chatDescription,
			...contactDescription,
			...formDescription,
			...messageDescription,
			...sequenceDescription,
			...templateDescription,
		],
	};

	methods = { listSearch, loadOptions, resourceMapping };

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				const run = operations[resource]?.[operation];
				if (!run) {
					throw new NodeOperationError(
						this.getNode(),
						`'${operation}' isn't something this node can do with '${resource}'`,
						{ itemIndex: i },
					);
				}
				const result = await run.call(this, i);
				for (const json of Array.isArray(result) ? result : [result]) {
					returnData.push({ json, pairedItem: { item: i } });
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				// Both keep an error that already is one of theirs as it is.
				if (error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error, { itemIndex: i });
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
