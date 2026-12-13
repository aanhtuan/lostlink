import * as Crypto from "expo-crypto";
import * as Picker from "expo-image-picker";
import * as Manipulator from "expo-image-manipulator";
import { Platform } from "react-native";
import { api } from "./client";
export type PickedPhoto = {
  id: string;
  uri: string;
  name: string;
  aspectRatio?: number;
};
export async function pickPhoto(camera = false): Promise<PickedPhoto | null> {
  if (camera) {
    const p = await Picker.requestCameraPermissionsAsync();
    if (!p.granted) throw new Error("Vui lòng cho phép camera trong cài đặt.");
  }
  const result = await (camera
    ? Picker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.9 })
    : Picker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.9 }));
  if (result.canceled) return null;
  const image = await Manipulator.manipulateAsync(
    result.assets[0].uri,
    [{ resize: { width: 1200 } }],
    { compress: 0.85, format: Manipulator.SaveFormat.JPEG },
  );
  return {
    id: Crypto.randomUUID(),
    uri: image.uri,
    name: "photo.jpg",
    aspectRatio: image.width / image.height,
  };
}
export async function appendPhoto(
  form: FormData,
  field: string,
  photo: PickedPhoto,
) {
  if (Platform.OS === "web") {
    const blob = await (await fetch(photo.uri)).blob();
    form.append(field, blob, photo.name);
  } else
    form.append(field, {
      uri: photo.uri,
      name: photo.name,
      type: "image/jpeg",
    } as unknown as Blob);
}
export async function uploadPhoto(
  photo: PickedPhoto,
  target: { report_id?: string; claim_id?: string },
) {
  const form = new FormData();
  await appendPhoto(form, "file", photo);
  form.append("media_id", photo.id);
  for (const [k, v] of Object.entries(target)) form.append(k, v);
  return (await api("/media", { method: "POST", body: form })).json();
}
