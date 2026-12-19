import { Alert } from "react-native";
import { apiRequest } from "../api/client";
import type { Client, OpenShift, Project } from "../types";
import { clientCoords, clientRadius, distanceMeters, formatDistance, getCurrentCoords } from "./geo";

function confirmOutside(clientName: string, distance: number) {
  return new Promise<boolean>((resolve) => {
    Alert.alert(
      "Você está fora da empresa",
      `Você está a ${formatDistance(distance)} de ${clientName}. Deseja mesmo iniciar a atividade?`,
      [
        { text: "Não", style: "cancel", onPress: () => resolve(false) },
        { text: "Sim", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/**
 * Inicia a jornada enviando a posição atual.
 * Fora do raio da empresa do projeto, pede confirmação. Retorna null se o usuário desistir.
 */
export async function startShiftWithLocation(project: Project, clients: Client[]) {
  const client = project.clientId ? clients.find((item) => item.id === project.clientId) : undefined;
  const site = clientCoords(client);
  const here = await getCurrentCoords();

  if (client && site && here) {
    const distance = distanceMeters(here, site);
    if (distance > clientRadius(client)) {
      const proceed = await confirmOutside(client.name, distance);
      if (!proceed) return null;
    }
  }

  return apiRequest<OpenShift>("/api/work-shifts", {
    method: "POST",
    body: {
      projectId: project.id,
      ...(here ? { latitude: here.latitude, longitude: here.longitude } : {}),
    },
  });
}
