import { prisma } from "@/lib/prisma";

type ExpoPushMessage = {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  sound?: "default" | null;
  channelId?: string;
  priority?: "default" | "normal" | "high";
};

function isExpoPushToken(token: string) {
  return /^Expo(nent)?PushToken\[.+]$/.test(token);
}

async function sendExpoPush(messages: ExpoPushMessage[]) {
  if (!messages.length) return;
  const chunks: ExpoPushMessage[][] = [];
  for (let i = 0; i < messages.length; i += 100) {
    chunks.push(messages.slice(i, i + 100));
  }

  for (const chunk of chunks) {
    try {
      const response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Accept-Encoding": "gzip, deflate",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(chunk),
      });
      if (!response.ok) {
        const text = await response.text().catch(() => "");
        console.error("[push] Expo API error", response.status, text);
        continue;
      }
      const payload = (await response.json()) as {
        data?: Array<{ status?: string; details?: { error?: string }; message?: string }>;
      };
      const invalid: string[] = [];
      for (let index = 0; index < (payload.data?.length ?? 0); index += 1) {
        const ticket = payload.data?.[index];
        if (ticket?.status === "error") {
          const error = ticket.details?.error ?? ticket.message ?? "";
          if (error === "DeviceNotRegistered" || /not (a )?registered/i.test(error)) {
            invalid.push(chunk[index]?.to ?? "");
          }
        }
      }
      const stale = invalid.filter(Boolean);
      if (stale.length) {
        await prisma.devicePushToken.deleteMany({ where: { token: { in: stale } } });
      }
    } catch (error) {
      console.error("[push] failed to send", error);
    }
  }
}

export async function sendPushToCollaborators(input: {
  collaboratorIds: string[];
  title: string;
  body: string;
  data?: Record<string, unknown>;
}) {
  const ids = [...new Set(input.collaboratorIds.filter(Boolean))];
  if (!ids.length) return;

  const collaborators = await prisma.collaborator.findMany({
    where: { id: { in: ids }, active: true },
    select: { id: true, email: true },
  });
  if (!collaborators.length) return;

  const emails = collaborators.map((item) => item.email.trim().toLowerCase());
  const users = await prisma.user.findMany({
    where: { email: { in: emails }, status: "active" },
    select: { id: true, email: true },
  });
  const userIds = users.map((user) => user.id);
  if (!userIds.length) return;

  const tokens = await prisma.devicePushToken.findMany({
    where: {
      OR: [{ userId: { in: userIds } }, { collaboratorId: { in: ids } }],
    },
    select: { token: true },
  });

  const unique = [...new Set(tokens.map((row) => row.token).filter(isExpoPushToken))];
  if (!unique.length) return;

  await sendExpoPush(
    unique.map((token) => ({
      to: token,
      title: input.title,
      body: input.body,
      data: input.data,
      sound: "default",
      channelId: "alertas",
      priority: "high",
    })),
  );
}
