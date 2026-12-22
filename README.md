# @wabee/n8n-nodes-wabee

This is an n8n community node. It lets you use [Wabee](https://wabee.chat) in your n8n workflows.

Wabee is a WhatsApp team inbox and marketing platform built on the official WhatsApp Business API: send approved templates, answer customers together, and run campaigns and drip sequences.

[Installation](#installation) ·
[Credentials](#credentials) ·
[Operations](#operations) ·
[Trigger events](#trigger-events) ·
[Usage](#usage) ·
[Compatibility](#compatibility) ·
[Resources](#resources)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation, with the package name `@wabee/n8n-nodes-wabee`.

## Credentials

You need a Wabee workspace on the Starter plan or higher. The trigger and drip sequences need a higher plan: Growth for the trigger, Pro for sequences. The free trial works too.

1. In Wabee, open **Developers → API** and create a key. Only owners and admins can do this.
2. In n8n, create a **Wabee API** credential and paste the key.

Make a key just for n8n, so you can turn it off without affecting anything else.

## Operations

| Resource | Operations |
| --- | --- |
| Message | Send Template, Send Text, Send File, Send Buttons, Send List, Send Form, Get Status |
| Contact | Create or Update, Get, Get Many, Delete, Remove Tag |
| Chat | Get Messages, Assign, Unassign, Close, Reopen |
| Campaign | Create, Get, Get Many, Cancel |
| Sequence | Add Contact, Remove Contact, Get Many |
| Template | Get Many |
| Form | Get Many |

The Wabee node also works as a tool for n8n's AI agents. It can message your customers, so add a human approval step or limit what the agent may do.

## Trigger events

**Wabee Trigger** starts a workflow when:

- a customer sends a message, or fills in a WhatsApp form
- a message you sent is delivered, read or fails
- a contact is added, opts out or opts back in
- a chat is assigned, closed or needs a reply from the team
- a tracked link is clicked
- a campaign or a contact's sequence finishes
- Meta approves, rejects, pauses or disables a template

The trigger adds a webhook to your Wabee workspace when you publish the workflow, and deletes it when you unpublish it. n8n must be reachable at a public `https://` address.

## Usage

**The 24-hour rule.** WhatsApp only allows texts, files, buttons, lists and forms within 24 hours of the customer's last message to you. At any other time, send a template.

**Filling in a template.** Pick a template from the list and the node shows a box for each value it needs. If the template comes from an expression, set **Specify Values** to **Using JSON**:

```json
{
  "variables": { "1": "Emma", "2": "A-4521" },
  "headerMediaUrl": "https://example.com/picture.jpg",
  "buttons": { "0": "A-4521" }
}
```

**Retries don't send twice.** You can turn on n8n's **Retry On Fail** for this node. Each item has its own key, so if Wabee already sent a message and only the answer got lost, the retry returns the first answer. To also prevent repeats between separate runs, set **Idempotency Key** to something of your own, such as an order ID. It is remembered for 24 hours.

**Testing the trigger.** After you start listening for a test event, wait 30 seconds before you send a WhatsApp message: that is how long a new webhook can take to start.

**If you change the webhook's secret in Wabee**, unpublish and publish the workflow within 24 hours so n8n gets the new one.

## Compatibility

Tested with n8n 2.50.18.

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [Wabee and n8n](https://wabee.chat/integrations/n8n)
- [Wabee API reference](https://wabee.chat/developers/api-reference)
- Questions: support@wabee.chat

## License

[MIT](LICENSE.md)
