export type OAgentSessionSkillSourceAugmentation = never;

declare module "o/plugin-sdk/agent-sessions" {
  interface Skill {
    source: string;
  }
}
