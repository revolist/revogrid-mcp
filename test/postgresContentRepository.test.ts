import type { Pool } from 'pg';
import { describe, expect, it, vi } from 'vitest';

import { PostgresContentRepository } from '../src/repositories/postgresContentRepository.js';

describe('PostgresContentRepository', () => {
  it('uses the materialized search vector for lexical matching and ranking', async () => {
    const query = vi.fn(() => Promise.resolve({ rows: [] }));
    const repository = new PostgresContentRepository(
      { query } as unknown as Pool,
      'document_chunks',
    );

    await repository.findLexicalCandidates('PluginProviders', {}, 5);

    const [statement, values] = query.mock.calls[0] ?? [];
    expect(statement).toContain(
      "search_vector @@ websearch_to_tsquery('english', $1)",
    );
    expect(statement).toMatch(/ts_rank_cd\(\s*search_vector,/);
    expect(statement).not.toContain('array_to_string(symbols');
    expect(values).toEqual(['PluginProviders', 'public', 5]);
  });

  it('only broadens a natural language miss and retains all filters', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    const repository = new PostgresContentRepository(
      { query } as unknown as Pool,
      'document_chunks',
    );
    await repository.findLexicalCandidates(
      'Core 4.35.0 built-in CSV beforeexport',
      {
        version: '4.35.0',
        framework: 'vanilla',
        product: 'core',
        requiresPro: false,
        packageName: '@revolist/revogrid',
        docTypes: ['api'],
      },
      20,
    );
    expect(query).toHaveBeenCalledTimes(2);
    const [[sql, strict], [fallbackSql, broad]] = query.mock.calls;
    expect(fallbackSql).toBe(sql);
    expect(broad[0]).toContain('csv OR beforeexport');
    expect(broad.slice(1)).toEqual(strict.slice(1));
    expect(broad).toContain('4.35.0');
    expect(broad).toContain('public');
  });

  it.each(['"exact phrase"', 'editing -paste', 'editing OR paste'])(
    'keeps explicit query syntax for %s',
    async (text) => {
      const query = vi.fn().mockResolvedValue({ rows: [] });
      const repository = new PostgresContentRepository(
        { query } as unknown as Pool,
        'document_chunks',
      );
      await repository.findLexicalCandidates(text, {}, 5);
      expect(query).toHaveBeenCalledTimes(1);
    },
  );
});
