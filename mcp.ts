import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { ensure, url } from './start.ts'
const server = new McpServer({ name: 'latex-studio', version: '2.1.0' })
const id = z.string(),
  path = z.string(),
  rev = z.number().int().describe('Current revision from read_file, or 0 for new file'),
  root = z.string().optional(),
  engine = z.enum(['pdflatex', 'xelatex', 'lualatex']).optional()
function tool(name: string, description: string, schema: z.ZodRawShape) {
  server.registerTool(name, { description, inputSchema: schema }, async (args: any) => {
    try {
      await ensure()
      const op =
        (
          {
            export_document: 'convert',
            rename_file: 'rename',
            delete_file: 'delete',
            duplicate_project: 'duplicate',
            update_project: 'settings',
            archive_project: 'settings',
            restore_project: 'settings',
            create_file: 'write_file',
          } as Record<string, string>
        )[name] || name
      if (name === 'create_file') args.rev = 0
      if (name === 'archive_project' || name === 'restore_project')
        args.archived = name === 'archive_project'
      if (
        name === 'update_project' &&
        Object.keys(args).every((k) => ['id', 'expectedUpdated'].includes(k))
      )
        throw Error('Provide at least one change')
      const r = await fetch(url + '/api/' + op, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...args, ai: true }),
      })
      const data = await r.json()
      if (r.ok && name === 'list_projects' && !Array.isArray(data))
        throw Error('Unexpected project list')
      if (name === 'compile_project' && data.logs) data.logs = data.logs.slice(-3500)
      if (name === 'list_files' && data.build) delete data.build.logs
      return {
        isError: !r.ok || data.ok === false,
        content: [{ type: 'text' as const, text: JSON.stringify(data) }],
      }
    } catch (e: any) {
      return {
        isError: true,
        content: [{ type: 'text' as const, text: JSON.stringify({ error: e.message }) }],
      }
    }
  })
}
tool('list_projects', 'List local projects including archived projects', {})
tool('create_project', 'Create local LaTeX project', {
  name: z.string().trim().min(1),
  template: z.enum(['Modern', 'Technical', 'Academic', 'ATS', 'Blank', 'Software_resume']).optional(),
})
const projectName = z.string().trim().min(1)
const expectedUpdated = z.number().int().describe('Copy updated from the latest get_project result.')
tool('get_project', 'Read project metadata, main document, per-document compilers and update stamp', {
  id,
})
tool(
  'update_project',
  'Rename, move, favorite or select a main document and compiler. Send only changed fields.',
  {
    id,
    expectedUpdated,
    name: projectName.optional(),
    folder: z.string().optional(),
    favorite: z.boolean().optional(),
    root,
    engine,
  },
)
tool(
  'duplicate_project',
  'Copy all source files, attachments and compiler settings to an independent project',
  { id, name: projectName },
)
tool('archive_project', 'Move a project to the recoverable archive', { id, expectedUpdated })
tool('restore_project', 'Return an archived project to the dashboard', { id, expectedUpdated })
tool(
  'delete_project',
  'Permanently delete an archived project, its history, messages and builds. Only after explicit approval for permanent deletion.',
  { id, expectedUpdated, confirmName: z.string().describe('Exact project name') },
)
tool(
  'create_file',
  'Create a new source file. A path like sections/education.tex creates nested folders.',
  { id, path, content: z.string() },
)
tool('copy_file', 'Duplicate a file to a new path without overwriting anything', {
  id,
  path,
  rev,
  to: z.string(),
})
tool(
  'delete_file',
  'Remove a non-main file. Recover through get_history and restore_revision with rev 0.',
  { id, path, rev },
)
tool('export_zip', 'Save the complete project source ZIP to Downloads/Resume', { id })
tool('export_file', 'Save an individual source file or asset to Downloads/Resume', { id, path })
tool('list_files', 'List paths, revisions and main document', { id })
tool('read_file', 'Read UTF-8 source and revision', { id, path, rev: rev.optional() })
tool('write_file', 'Save or create UTF-8 source', { id, path, rev, content: z.string() })
tool('edit_file', 'Replace an exact substring, unique by default', {
  id,
  path,
  rev,
  before: z.string(),
  after: z.string(),
  replaceAll: z
    .boolean()
    .optional()
    .describe('Replace all exact matches instead of requiring exactly one'),
})
tool('search_project', 'Search project source', {
  id,
  query: z.string().min(1),
  matchCase: z.boolean().optional(),
  whole: z.boolean().optional(),
  regex: z.boolean().optional(),
})
tool('compile_project', 'Compile a project root and return diagnostics', {
  id,
  root,
  engine,
  year: z.enum(['2025', '2026']).optional(),
})
tool('get_compile_logs', 'Read last build log', { id, root })
tool('export_pdf', 'Export current compiled PDF to Downloads/Resume', { id, root, engine })
tool('export_document', 'Convert a root using Pandoc and save under Downloads/Resume', {
  id,
  root,
  format: z.enum(['docx', 'html', 'md']),
})
tool(
  'rename_file',
  'Rename a file using its current revision. Supply the full destination path including extension.',
  { id, path, rev, to: z.string() },
)
tool('get_history', 'List file revisions', { id, path })
tool('restore_revision', 'Restore a revision as a new edit', {
  id,
  path,
  rev,
  sourceRev: z.number().int(),
})
await server.connect(new StdioServerTransport())
