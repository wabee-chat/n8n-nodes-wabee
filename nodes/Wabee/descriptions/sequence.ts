import type { INodeProperties } from 'n8n-workflow';
import { contactField, returnAllFields } from './common';

const show = (...operation: string[]) => ({ resource: ['sequence'], operation });

export const sequenceDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['sequence'] } },
		options: [
			{
				name: 'Add Contact',
				value: 'addContact',
				description: 'Start a drip sequence for a contact',
				action: 'Add contact to sequence',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Retrieve a list of sequences',
				action: 'Get many sequences',
			},
			{
				name: 'Remove Contact',
				value: 'removeContact',
				description: 'Stop a drip sequence for a contact',
				action: 'Remove contact from sequence',
			},
		],
		default: 'addContact',
	},
	{
		displayName: 'Sequence',
		name: 'sequence',
		type: 'resourceLocator',
		required: true,
		default: { mode: 'list', value: '' },
		displayOptions: { show: show('addContact', 'removeContact') },
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: 'Choose a sequence...',
				typeOptions: { searchListMethod: 'searchSequences', searchable: true },
			},
			{ displayName: 'By ID', name: 'id', type: 'string', placeholder: 'e.g. 3hJk9QxV2mTr8LpA' },
		],
	},
	contactField('phone', 'Phone', show('addContact', 'removeContact')),
	...returnAllFields(show('getAll'), 'sequences'),
];
