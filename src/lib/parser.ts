import { CloudProvider, InstanceSpec } from "./types";
import { getCatalog } from "./catalog";

interface ParsedInstance {
  instanceType: string;
  count: number;
}

function detectProvider(text: string): CloudProvider | null {
  const lower = text.toLowerCase();
  if (lower.includes("aws") || lower.includes("amazon") || lower.includes("ec2")) return "aws";
  if (lower.includes("gcp") || lower.includes("google cloud") || lower.includes("google compute")) return "gcp";
  if (lower.includes("azure") || lower.includes("microsoft")) return "azure";
  return null;
}

function parseAWSInstances(text: string): ParsedInstance[] {
  const instances: ParsedInstance[] = [];
  // Match AWS instance types like m6i.xlarge, c6i.2xlarge, t3.large, etc.
  const awsPattern = /(\d+\s*x\s*)?([a-z]\d[a-z]?\.(?:\d+x)?large(?:\.metal)?)/gi;
  let match;
  while ((match = awsPattern.exec(text)) !== null) {
    const countStr = match[1];
    const count = countStr ? parseInt(countStr.trim()) : 1;
    const instanceType = match[2].toLowerCase();
    instances.push({ instanceType, count });
  }
  return instances;
}

function parseGCPInstances(text: string): ParsedInstance[] {
  const instances: ParsedInstance[] = [];
  // Match GCP instance types like n2-standard-4, c2-standard-8, e2-standard-4, n2-highmem-4
  const gcpPattern = /(\d+\s*x\s*)?([a-z]\d-(?:standard|highmem|highcpu)-\d+)/gi;
  let match;
  while ((match = gcpPattern.exec(text)) !== null) {
    const countStr = match[1];
    const count = countStr ? parseInt(countStr.trim()) : 1;
    const instanceType = match[2].toLowerCase();
    instances.push({ instanceType, count });
  }
  return instances;
}

function parseAzureInstances(text: string): ParsedInstance[] {
  const instances: ParsedInstance[] = [];
  // Match Azure instance types like Standard_D4s_v5, Standard_F4s_v2, Standard_B4ms
  const azurePattern = /(\d+\s*x\s*)?(Standard_[A-Z]\d+(?:s|ms)?_v\d+|Standard_[A-Z]\d+ms)/gi;
  let match;
  while ((match = azurePattern.exec(text)) !== null) {
    const countStr = match[1];
    const count = countStr ? parseInt(countStr.trim()) : 1;
    const instanceType = match[2];
    instances.push({ instanceType, count });
  }
  return instances;
}

function resolveInstanceSpec(provider: CloudProvider, instanceType: string): InstanceSpec | null {
  const catalog = getCatalog(provider);
  const found = catalog.find((i) => i.instanceType.toLowerCase() === instanceType.toLowerCase());
  if (!found) return null;
  return {
    provider,
    instanceType: found.instanceType,
    vcpu: found.vcpu,
    memoryGB: found.memoryGB,
    pricePerHour: found.pricePerHour,
    pricePerMonth: found.pricePerMonth,
    category: found.category,
  };
}

export function parseConfigText(text: string): { provider: CloudProvider; instances: InstanceSpec[] } | null {
  const provider = detectProvider(text);
  if (!provider) return null;

  let parsed: ParsedInstance[] = [];
  if (provider === "aws") parsed = parseAWSInstances(text);
  else if (provider === "gcp") parsed = parseGCPInstances(text);
  else if (provider === "azure") parsed = parseAzureInstances(text);

  if (parsed.length === 0) return null;

  const instances: InstanceSpec[] = [];
  for (const p of parsed) {
    const spec = resolveInstanceSpec(provider, p.instanceType);
    if (spec) {
      for (let i = 0; i < p.count; i++) {
        instances.push({ ...spec });
      }
    }
  }

  if (instances.length === 0) return null;
  return { provider, instances };
}

export function getProviderLabel(provider: CloudProvider): string {
  switch (provider) {
    case "aws": return "AWS";
    case "gcp": return "Google Cloud";
    case "azure": return "Azure";
  }
}
