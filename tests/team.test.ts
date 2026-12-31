import { describe, it, expect } from "vitest";
import { JoinTeamSchema } from "@/lib/schemas/team";

describe("JoinTeamSchema", () => {
  it.each(["a1b2c3d4", "A1B2C3D4", "a1B2c3D4", "  a1b2c3d4\t\n"])(
    "normalizes invite code %j to the stored uppercase code",
    (inviteCode) => {
      expect(JoinTeamSchema.parse({ inviteCode })).toEqual({
        inviteCode: "A1B2C3D4",
      });
    },
  );

  it.each(["", " \t\n"])("rejects blank invite code %j", (inviteCode) => {
    expect(JoinTeamSchema.safeParse({ inviteCode }).success).toBe(false);
  });

  it("rejects non-string invite codes", () => {
    expect(JoinTeamSchema.safeParse({ inviteCode: 12345678 }).success).toBe(false);
  });
});
