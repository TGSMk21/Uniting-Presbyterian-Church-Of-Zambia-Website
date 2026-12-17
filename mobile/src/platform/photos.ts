// A photo for a branch's event: taken now or chosen from the phone, then made smaller on
// the phone before it is sent, as the website does (docs/design/STAFF-APP.md).
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";
import { shrinkTo } from "../lib/staffContent.js";

export type Photo = { uri: string; width: number; height: number };
export type PickResult = { photo: Photo } | { cancelled: true } | { denied: true } | { failed: true };

export async function pickPhoto(source: "camera" | "library"): Promise<PickResult> {
  try {
    if (source === "camera") {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) return { denied: true };
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1, exif: false };
    const result = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled || !result.assets?.[0]) return { cancelled: true };
    const asset = result.assets[0];
    return { photo: await shrink({ uri: asset.uri, width: asset.width, height: asset.height }) };
  } catch {
    return { failed: true };
  }
}

async function shrink(photo: Photo): Promise<Photo> {
  const size = shrinkTo(photo.width, photo.height);
  const context = ImageManipulator.manipulate(photo.uri);
  if (size) context.resize(size);
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.82, format: SaveFormat.JPEG });
  return { uri: saved.uri, width: saved.width, height: saved.height };
}

// The upload form the staff photo address expects: one field, "image".
export async function photoForm(photo: Photo): Promise<FormData> {
  const form = new FormData();
  if (Platform.OS === "web") {
    const blob = await (await fetch(photo.uri)).blob();
    form.append("image", blob, "photo.jpg");
  } else {
    form.append("image", { uri: photo.uri, name: "photo.jpg", type: "image/jpeg" } as unknown as Blob);
  }
  return form;
}
