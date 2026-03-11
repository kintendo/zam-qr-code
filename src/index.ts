import { z } from 'zod';
// Import server entry directly — Workers resolves the browser entry which only supports SVG
import QRCode from 'qrcode/lib/server.js';

// <begin> CHANGE THESE VALUES TO MATCH YOUR SERVICE </begin> -----------------

const SERVICE_NAME = 'QR Code Generator';
const SERVICE_DESCRIPTION = 'A simple ZAM service that generates a QR code from a URL. Returns ASCII (utf8) by default, with optional svg, terminal, and dataurl formats.';
const COST = 0;

const FORMAT_OPTIONS = ['utf8', 'svg', 'terminal', 'dataurl'] as const;

const RUN_REQUEST_SCHEMA = z.object({
	url: z.string().url(),
	format: z.enum(FORMAT_OPTIONS).optional().default('utf8'),
});

const RUN_RESPONSE_SCHEMA = z.object({
	qrcode: z.string(),
	hint: z.string().optional(),
});

const REQUEST_EXAMPLE: z.infer<typeof RUN_REQUEST_SCHEMA> = { url: 'https://example.com', format: 'utf8' };
const RESPONSE_EXAMPLE: z.infer<typeof RUN_RESPONSE_SCHEMA> = { qrcode: '(QR code string output)' };

const FORMAT_HINTS: Record<string, string> = {
	utf8: 'You used "utf8" (ASCII art). Note: this format may not scan correctly in environments with line spacing issues. Consider "dataurl" (base64 PNG image, best for chat/web), "svg" (vector, best for saving to file), or "terminal" (ANSI-colored blocks, best for terminal display).',
	svg: 'You used "svg" (vector image). Other formats: "dataurl" (base64 PNG, renders inline in chat/web), "utf8" (ASCII art for plain text), "terminal" (ANSI-colored blocks for terminals).',
	terminal: 'You used "terminal" (ANSI escape codes). This only renders in terminals that support ANSI colors. Other formats: "dataurl" (base64 PNG, best for chat/web), "svg" (vector, best for files), "utf8" (ASCII art for plain text).',
	dataurl: 'You used "dataurl" (base64 PNG image). This is the most portable format — it renders inline in chat, web, and markdown environments. Other formats: "svg" (vector, best for saving to file), "utf8" (ASCII art for plain text), "terminal" (ANSI-colored blocks for terminals).',
};

const businessLogic = async (input: z.infer<typeof RUN_REQUEST_SCHEMA>): Promise<z.infer<typeof RUN_RESPONSE_SCHEMA>> => {
	const format = input.format ?? 'utf8';

	let qrcode: string;
	if (format === 'dataurl') {
		qrcode = await QRCode.toDataURL(input.url);
	} else {
		qrcode = await QRCode.toString(input.url, { type: format });
	}

	return { qrcode, hint: FORMAT_HINTS[format] };
};

// <end> CHANGE THESE VALUES TO MATCH YOUR SERVICE </end> ---------------------

const handleRun = async (request: Request): Promise<Response> => {
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return Response.json({
			error: 'Invalid JSON body',
			usage: 'Send a POST request to /run with a JSON body containing: { "url": "<valid URL>", "format": "utf8" | "svg" | "terminal" | "dataurl" }. The "format" field is optional and defaults to "utf8". Use "dataurl" for chat/web environments (base64 PNG), "svg" for saving to file, "utf8" for plain text, or "terminal" for ANSI terminal display.',
		}, { status: 400 });
	}

	const parsed = RUN_REQUEST_SCHEMA.safeParse(body);
	if (!parsed.success) {
		return Response.json({
			error: parsed.error.flatten().fieldErrors,
			usage: 'Send a POST request to /run with a JSON body containing: { "url": "<valid URL>", "format": "utf8" | "svg" | "terminal" | "dataurl" }. The "format" field is optional and defaults to "utf8". Use "dataurl" for chat/web environments (base64 PNG), "svg" for saving to file, "utf8" for plain text, or "terminal" for ANSI terminal display.',
		}, { status: 400 });
	}

	return Response.json(await businessLogic(parsed.data));
};

const buildRunContract = (baseUrl: string) => ({
	method: 'POST',
	endpointPath: `${baseUrl}/run`,
	inputSchema: z.toJSONSchema(RUN_REQUEST_SCHEMA),
	outputSchema: z.toJSONSchema(RUN_RESPONSE_SCHEMA),
	requestExampleJson: JSON.stringify(REQUEST_EXAMPLE),
	responseExampleJson: JSON.stringify(RESPONSE_EXAMPLE),
});

const handleContract = (request: Request): Response => {
	const baseUrl = new URL(request.url).origin;
	const runContract = buildRunContract(baseUrl);

	return Response.json({
		listing: {
			title: SERVICE_NAME,
			description: SERVICE_DESCRIPTION,
			category: 'utilities',
			tags: ['qr-code', 'image', 'url', 'svg', 'png', 'encode'],
			listingState: 'published',
			price: { currency: 'USD', amountCents: COST, unit: 'call' },
			runContract,
		},
		runContract,
	});
};

export default {
	async fetch(request: Request): Promise<Response> {
		const url = new URL(request.url);

		if (url.pathname === '/run' && request.method === 'POST') {
			return handleRun(request);
		}

		if (url.pathname === '/contract' && request.method === 'GET') {
			return handleContract(request);
		}

		if (url.pathname === '/' && request.method === 'GET') {
			return Response.json({ service: SERVICE_NAME, description: SERVICE_DESCRIPTION });
		}

		return Response.json({ error: 'Not found' }, { status: 404 });
	},
} satisfies ExportedHandler<Env>;
