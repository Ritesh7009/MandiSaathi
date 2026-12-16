import 'react';

export interface WebMcpToolDefinition<TArgs = Record<string, unknown>> {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
  annotations?: {
    readOnlyHint?: boolean;
  };
  execute: (args: TArgs) => Promise<string | Record<string, unknown>> | string | Record<string, unknown>;
}

export interface BrowserModelContext {
  registerTool?: (tool: WebMcpToolDefinition<Record<string, unknown>>) => void;
  unregisterTool?: (name: string) => void;
  provideContext?: (context: { tools: WebMcpToolDefinition<Record<string, unknown>>[] }) => void;
}

export interface WebCmdPageSnapshot {
  page: string;
  path: string;
  title: string;
  state: Record<string, unknown>;
  selectors: Record<string, string>;
  tools: Array<{
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
  }>;
  updatedAt: string;
}

export interface WebCmdRuntimeBridge {
  version: string;
  app: string;
  getPageContext: () => WebCmdPageSnapshot;
  listTools: () => Array<{
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
  }>;
  callTool: (name: string, args?: Record<string, unknown>) => Promise<unknown>;
}

declare global {
  interface Navigator {
    modelContext?: BrowserModelContext;
  }
  interface Document {
    modelContext?: BrowserModelContext;
  }
  interface Window {
    __WEBCMD__?: WebCmdRuntimeBridge;
  }
}

declare module 'react' {
  interface HTMLAttributes<T> {
    toolname?: string;
    tooldescription?: string;
    toolparamdescription?: string;
    toolautosubmit?: boolean;
  }
  interface FormHTMLAttributes<T> {
    toolname?: string;
    tooldescription?: string;
    toolautosubmit?: boolean;
  }
  interface InputHTMLAttributes<T> {
    toolparamdescription?: string;
  }
  interface SelectHTMLAttributes<T> {
    toolparamdescription?: string;
  }
  interface TextareaHTMLAttributes<T> {
    toolparamdescription?: string;
  }
}
