type ViewingEntry = { userId: number; publicId: string };

const viewingBySocket = new Map<string, ViewingEntry>();

export function setConversationViewing(socketId: string, userId: number, publicId: string | null) {
  if (!publicId) {
    viewingBySocket.delete(socketId);
    return;
  }

  viewingBySocket.set(socketId, { userId, publicId });
}

export function clearSocketConversationViewing(socketId: string) {
  viewingBySocket.delete(socketId);
}

export function isUserViewingConversation(userId: number, publicId: string): boolean {
  for (const entry of viewingBySocket.values()) {
    if (entry.userId === userId && entry.publicId === publicId) return true;
  }
  return false;
}
