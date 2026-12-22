import { handleAssistant } from './handler.ts'

Deno.serve((request) => handleAssistant(request, (name) => Deno.env.get(name)))
