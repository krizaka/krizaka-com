import { LLMS_HEADERS, renderLlms } from "@/lib/llms";

// Built once per deployment: the family, the pages and the published packages (lib/llms.ts).
export const dynamic = "force-static";

export function GET() {
  return new Response(renderLlms("llms-full.txt"), { headers: LLMS_HEADERS });
}
