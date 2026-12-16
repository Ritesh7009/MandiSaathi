import { useEffect, useRef } from 'react';
import type {
  BrowserModelContext,
  WebCmdPageSnapshot,
  WebCmdRuntimeBridge,
  WebMcpToolDefinition,
} from '../types/webcmd';

interface RegisteredToolEntry {
  scope: 'global' | 'page';
  tool: WebMcpToolDefinition<Record<string, unknown>>;
}

const toolRegistry = new Map<string, RegisteredToolEntry>();
let activePageContext: Omit<WebCmdPageSnapshot, 'tools' | 'updatedAt'> = {
  page: 'home',
  path: '/',
  title: 'MandiSaathi',
  state: {},
  selectors: {},
};

function getBrowserContexts(): BrowserModelContext[] {
  if (typeof window === 'undefined') return [];
  const contexts: BrowserModelContext[] = [];
  if (navigator?.modelContext) contexts.push(navigator.modelContext);
  if (document?.modelContext && document.modelContext !== navigator?.modelContext) {
    contexts.push(document.modelContext);
  }
  return contexts;
}

function registerWithBrowser(tool: WebMcpToolDefinition<Record<string, unknown>>): void {
  for (const ctx of getBrowserContexts()) {
    try {
      ctx.unregisterTool?.(tool.name);
      ctx.registerTool?.(tool);
    } catch {
      // Ignore unsupported experimental WebMCP errors
    }
  }
}

function unregisterFromBrowser(name: string): void {
  for (const ctx of getBrowserContexts()) {
    try {
      ctx.unregisterTool?.(name);
    } catch {
      // Ignore unsupported experimental WebMCP errors
    }
  }
}

function syncProvideContext(): void {
  const allTools = Array.from(toolRegistry.values()).map((entry) => entry.tool);
  for (const ctx of getBrowserContexts()) {
    if (typeof ctx.provideContext === 'function' && typeof ctx.registerTool !== 'function') {
      try {
        ctx.provideContext({ tools: allTools });
      } catch {
        // Ignore unsupported experimental WebMCP errors
      }
    }
  }
}

function ensureWindowBridge(): void {
  if (typeof window === 'undefined') return;
  if (window.__WEBCMD__) return;

  const bridge: WebCmdRuntimeBridge = {
    version: '1.0',
    app: 'MandiSaathi',
    getPageContext: (): WebCmdPageSnapshot => ({
      ...activePageContext,
      tools: Array.from(toolRegistry.values()).map(({ tool }) => ({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
      })),
      updatedAt: new Date().toISOString(),
    }),
    listTools: () =>
      Array.from(toolRegistry.values()).map(({ tool }) => ({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
      })),
    callTool: async (name: string, args: Record<string, unknown> = {}) => {
      const entry = toolRegistry.get(name);
      if (!entry) {
        throw new Error(`WebCmd tool "${name}" is not registered on the current page (${activePageContext.path}).`);
      }
      const result = await entry.tool.execute(args);
      return result;
    },
  };

  window.__WEBCMD__ = bridge;
}

export interface UseWebCmdPageOptions {
  page: string;
  path: string;
  title: string;
  state?: Record<string, unknown>;
  selectors?: Record<string, string>;
  tools?: WebMcpToolDefinition<Record<string, unknown>>[];
  scope?: 'global' | 'page';
}

/**
 * Registers structured page context, stable selectors, and WebMCP/WebCmd executable tools
 * for the active page or global shell, keeping closures fresh without thrashing browser tool state.
 */
export function useWebCmdPage({
  page,
  path,
  title,
  state = {},
  selectors = {},
  tools = [],
  scope = 'page',
}: UseWebCmdPageOptions): void {
  const latestToolsRef = useRef(tools);
  latestToolsRef.current = tools;

  useEffect(() => {
    ensureWindowBridge();
    if (scope === 'page') {
      activePageContext = {
        page,
        path,
        title,
        state,
        selectors,
      };
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('data-webcmd-page', page);
      }
    }
  }, [page, path, title, state, selectors, scope]);

  const toolSignature = tools.map((t) => t.name).join('|');

  useEffect(() => {
    ensureWindowBridge();
    const registeredNames: string[] = [];

    for (const def of latestToolsRef.current) {
      const wrappedTool: WebMcpToolDefinition<Record<string, unknown>> = {
        name: def.name,
        description: def.description,
        inputSchema: def.inputSchema,
        annotations: def.annotations,
        execute: async (args) => {
          const current = latestToolsRef.current.find((t) => t.name === def.name);
          if (!current) {
            throw new Error(`Tool "${def.name}" is no longer active.`);
          }
          const output = await current.execute(args || {});
          return typeof output === 'string' ? output : JSON.stringify(output);
        },
      };
      toolRegistry.set(def.name, { scope, tool: wrappedTool });
      registerWithBrowser(wrappedTool);
      registeredNames.push(def.name);
    }

    syncProvideContext();

    return () => {
      for (const name of registeredNames) {
        toolRegistry.delete(name);
        unregisterFromBrowser(name);
      }
      syncProvideContext();
    };
  }, [toolSignature, scope]);
}
