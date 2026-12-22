import type { IDataObject } from 'n8n-workflow';

const pick = (row: IDataObject, keys: string[]): IDataObject =>
	Object.fromEntries(keys.filter((k) => k in row).map((k) => [k, row[k]]));

export const simplifyContact = (contact: IDataObject) =>
	pick(contact, ['id', 'phone', 'name', 'email', 'tags', 'attributes', 'optIn', 'lastMessageAt']);

export const simplifyTemplate = (template: IDataObject) =>
	pick(template, ['name', 'language', 'category', 'header', 'body', 'variables', 'buttons']);
