import type { INodeProperties } from 'n8n-workflow';
import { returnAllFields } from './common';

const show = { resource: ['form'], operation: ['getAll'] };

export const formDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['form'] } },
		options: [
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Retrieve a list of WhatsApp forms',
				action: 'Get many forms',
			},
		],
		default: 'getAll',
	},
	...returnAllFields(show, 'forms'),
];
