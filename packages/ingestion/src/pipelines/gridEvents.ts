import ts from 'typescript';
import type { PublicExport } from '../sources/packageCatalog.js';

import type {
  CapabilityRecord,
  DocumentChunk,
  PackageRecord,
} from '@revogrid-mcp/content-model';

// Stencil declares the host's public DOM events globally, outside the barrel of
// named exports. Do not expose other declarations in the generated file.
export function gridEvents(
  source: string,
  core: PackageRecord,
  exports: PublicExport[],
) {
  const signatures = new Map(
    exports
      .filter((item) => item.packageName === core.name)
      .map((item) => [item.name, item.signature]),
  );
  const file = ts.createSourceFile(
    'components.d.ts',
    source,
    ts.ScriptTarget.Latest,
    true,
  );
  const chunks: DocumentChunk[] = [];
  const capabilities: CapabilityRecord[] = [];
  const sourcePath = 'revogrid/src/components.d.ts';
  const mapName = 'HTMLRevoGridElementEventMap';
  for (const statement of file.statements) {
    if (
      !ts.isModuleDeclaration(statement) ||
      !(statement.flags & ts.NodeFlags.GlobalAugmentation) ||
      !statement.body ||
      !ts.isModuleBlock(statement.body)
    )
      continue;
    for (const declaration of statement.body.statements) {
      if (
        !ts.isInterfaceDeclaration(declaration) ||
        declaration.name.text !== mapName
      )
        continue;
      const events = new Map<string, string>();
      for (const member of declaration.members) {
        if (
          ts.isPropertySignature(member) &&
          member.type &&
          (ts.isStringLiteral(member.name) || ts.isIdentifier(member.name))
        ) {
          events.set(
            member.name.text,
            member.type.getText(file).replace(/\s+/g, ' '),
          );
        }
      }
      const line =
        file.getLineAndCharacterOfPosition(declaration.getStart(file)).line + 1;
      const url =
        'https://github.com/revolist/revogrid/blob/' +
        (core.sourceRevision ?? 'main') +
        '/src/components.d.ts#L' +
        line;
      const entries: [string, string][] = [[mapName, ''], ...events];
      for (const [name, detail] of entries) {
        const id = 'dom:' + core.name + ':' + name;
        const payload = signatures.get(detail);
        // Include immediate union alternatives and inherited fields when they
        // are themselves supported public declarations.
        const related = Array.from(
          payload?.matchAll(/(?:extends|\|)\s+([A-Z]\w*)/g) ?? [],
        )
          .map((match) => signatures.get(match[1] ?? ''))
          .filter(Boolean)
          .slice(0, 3);
        const signature = detail
          ? [
              `grid.addEventListener('${name}', event => { /* event.detail: ${detail} */ })`,
              payload,
              ...related,
            ]
              .filter(Boolean)
              .join('\n')
          : declaration.getText(file).replace(/\s+/g, ' ');
        const symbolKind = detail ? 'event' : 'interface';
        const names = detail ? [name] : [...events.keys()];
        chunks.push({
          id,
          title: name,
          body: signature,
          summary: signature.slice(0, 300),
          surface: 'core',
          docType: 'api',
          version: core.version,
          requiresPro: false,
          symbols: [name, ...(detail ? [detail] : names)],
          url,
          sourcePath,
          product: 'core',
          packageName: core.name,
          packageVersion: core.version,
          sourceRevision: core.sourceRevision,
          visibility: 'public',
          symbolKind,
          signature,
          authority: 100,
        });
        capabilities.push({
          id,
          name,
          aliases: [],
          product: 'core',
          packageName: core.name,
          packageVersion: core.version,
          tier: 'core',
          requiresPro: false,
          visibility: 'public',
          stability: 'stable',
          frameworks: ['vanilla', 'react', 'angular', 'vue', 'svelte'],
          symbolKind,
          signature,
          configuration: [],
          configurationKeys: [],
          methods: [],
          events: names,
          dependencies: [],
          peerDependencies: [],
          relations: [],
          relatedExampleIds: [],
          evidence: [
            {
              chunkId: id,
              repository: 'revogrid',
              revision: core.sourceRevision,
              sourcePath,
              url,
              authority: 100,
            },
          ],
        });
      }
    }
  }
  return { chunks, capabilities };
}
