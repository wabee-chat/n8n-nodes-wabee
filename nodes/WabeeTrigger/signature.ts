import { createHmac, timingSafeEqual } from 'crypto';

const MAX_AGE_SECONDS = 5 * 60;

/**
 * Whether Wabee sent this body, unchanged and just now. The header is `t=<unix seconds>,v1=<hex>`, with a second v1
 * for a day after the secret was changed. https://wabee.chat/developers/webhooks#verify-the-signature
 */
export function isFromWabee(
	header: string | undefined,
	rawBody: Buffer | string,
	secret: string,
	now = Date.now(),
): boolean {
	const parts = (header ?? '').split(',').map((part) => part.trim().split('='));
	const sentAt = parts.find(([key]) => key === 't')?.[1] ?? '';
	if (!/^\d+$/.test(sentAt) || Math.abs(now / 1000 - Number(sentAt)) > MAX_AGE_SECONDS)
		return false;
	const expected = Buffer.from(
		createHmac('sha256', secret).update(`${sentAt}.`).update(rawBody).digest('hex'),
	);
	return parts.some(([key, value]) => {
		if (key !== 'v1' || !value) return false;
		const given = Buffer.from(value);
		return given.length === expected.length && timingSafeEqual(given, expected);
	});
}
