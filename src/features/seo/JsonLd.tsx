import { graph, jsonLdScript, type Node } from '@almash/kit/seo';

/** One JSON-LD block. Only real data goes in; ratings never appear without real reviews. */
export function JsonLd({ nodes }: { nodes: ReadonlyArray<Node | null | undefined> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(graph(nodes)) }} />;
}
