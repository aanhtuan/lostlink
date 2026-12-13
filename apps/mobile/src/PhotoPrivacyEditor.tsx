import { useEffect, useState } from "react";
import { Image, Platform, Text, View } from "react-native";
import * as Crypto from "expo-crypto";
import * as FileSystem from "expo-file-system/legacy";
import { api } from "./client";
import { appendPhoto, type PickedPhoto } from "./photos";
import {
  Button,
  Card,
  ErrorText,
  useAction,
  useI18n,
  useStyles,
  useTheme,
} from "./ui";

type Region = {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: "qr" | "text" | "manual";
};
type Inspection = {
  width: number;
  height: number;
  regions: Region[];
  ocr_available: boolean;
  qr_available: boolean;
};
const round = (n: number) => Math.round(n * 10_000) / 10_000;
const percent = (n: number): `${number}%` => `${n * 100}%`;

export function PhotoPrivacyEditor({
  photo,
  onClose,
  onConfirm,
}: {
  photo: PickedPhoto;
  onClose: () => void;
  onConfirm: (photo: PickedPhoto, redacted: boolean) => void;
}) {
  const { tr } = useI18n();
  const s = useStyles();
  const { colors } = useTheme();
  const action = useAction();
  const [ratio, setRatio] = useState(photo.aspectRatio || 1);
  const [regions, setRegions] = useState<Region[]>([]);
  const [active, setActive] = useState(0);
  const [scanning, setScanning] = useState(true);
  const [scanNotice, setScanNotice] = useState<
    "missing" | "partial" | "complete"
  >("complete");
  const [preview, setPreview] = useState("");

  useEffect(() => {
    const request = new AbortController();
    async function scan() {
      try {
        const form = new FormData();
        await appendPhoto(form, "file", photo);
        if (request.signal.aborted) return;
        const response = await api("/photo-privacy/inspect", {
          method: "POST",
          body: form,
          signal: request.signal,
        });
        const data: Inspection = await response.json();
        if (!request.signal.aborted) {
          setRatio(data.width / data.height);
          setRegions(data.regions);
          setScanNotice(
            data.ocr_available && data.qr_available ? "complete" : "partial",
          );
        }
      } catch {
        if (!request.signal.aborted) setScanNotice("missing");
      } finally {
        if (!request.signal.aborted) setScanning(false);
      }
    }
    void scan();
    return () => request.abort();
  }, [photo]);

  function adjust(key: "x" | "y" | "w" | "h", delta: number) {
    setRegions((current) =>
      current.map((region, i) => {
        if (i !== active) return region;
        const max = {
          x: 1 - region.w,
          y: 1 - region.h,
          w: 1 - region.x,
          h: 1 - region.y,
        };
        const min =
          key === "x" || key === "y" ? 0 : Math.min(region[key], 0.025);
        return {
          ...region,
          [key]: round(Math.max(min, Math.min(max[key], region[key] + delta))),
        };
      }),
    );
  }

  async function renderPreview() {
    const form = new FormData();
    await appendPhoto(form, "file", photo);
    form.append("masks", JSON.stringify({ regions }));
    const response = await api("/photo-privacy/flatten", {
      method: "POST",
      body: form,
    });
    const { jpeg } = (await response.json()) as { jpeg: string };
    if (!jpeg)
      throw new Error(
        tr(
          "Không tạo được ảnh đã che.",
          "Could not create the redacted photo.",
        ),
      );
    setPreview(jpeg);
  }

  async function confirmPreview() {
    let uri = `data:image/jpeg;base64,${preview}`;
    if (Platform.OS !== "web") {
      if (!FileSystem.cacheDirectory)
        throw new Error(
          tr(
            "Không mở được bộ nhớ đệm ảnh.",
            "Could not open the photo cache.",
          ),
        );
      uri = `${FileSystem.cacheDirectory}redacted-${Crypto.randomUUID()}.jpg`;
      await FileSystem.writeAsStringAsync(uri, preview, {
        encoding: FileSystem.EncodingType.Base64,
      });
    }
    onConfirm({ ...photo, uri }, true);
  }

  const buttons = [
    ["x", -0.02, tr("Trái", "Left")],
    ["x", 0.02, tr("Phải", "Right")],
    ["y", -0.02, tr("Lên", "Up")],
    ["y", 0.02, tr("Xuống", "Down")],
    ["w", -0.02, tr("Hẹp hơn", "Narrower")],
    ["w", 0.02, tr("Rộng hơn", "Wider")],
    ["h", -0.02, tr("Thấp hơn", "Shorter")],
    ["h", 0.02, tr("Cao hơn", "Taller")],
  ] as const;
  return (
    <Card>
      <Text accessibilityRole="header" style={s.label}>
        {tr("Kiểm tra thông tin trên ảnh", "Review photo privacy")}
      </Text>
      <Text style={s.muted} accessibilityLiveRegion="polite">
        {preview
          ? tr(
              "Đây là ảnh sẽ xuất hiện trên tin.",
              "This is the photo that will appear on the report.",
            )
          : scanning
            ? tr("Đang dò vùng chữ và mã QR…", "Looking for text and QR codes…")
            : scanNotice !== "complete"
              ? tr(
                  "Dò tự động chưa đầy đủ. Bạn vẫn có thể thêm vùng che.",
                  "The automatic check was incomplete. You can still add masks.",
                )
              : tr(
                  "Dò tự động có thể bỏ sót. Kiểm tra mã thẻ, mã QR và các thông tin riêng trước khi dùng ảnh.",
                  "Detection can miss details. Check ID numbers, QR codes and other private details before using the photo.",
                )}
      </Text>
      <View
        style={{
          width: "100%",
          maxWidth: Math.min(520, 480 * ratio),
          aspectRatio: ratio,
          alignSelf: "center",
          backgroundColor: colors.bg,
        }}
      >
        <Image
          source={{
            uri: preview ? `data:image/jpeg;base64,${preview}` : photo.uri,
          }}
          accessibilityLabel={
            preview
              ? tr("Ảnh đã che", "Redacted photo")
              : tr("Ảnh đang kiểm tra", "Photo under review")
          }
          resizeMode="stretch"
          style={{ width: "100%", height: "100%" }}
        />
        {!preview &&
          regions.map((region, i) => (
            <View
              pointerEvents="none"
              key={i}
              style={{
                position: "absolute",
                left: percent(region.x),
                top: percent(region.y),
                width: percent(region.w),
                height: percent(region.h),
                backgroundColor: "#0c111b",
                borderColor: i === active ? "#fbbf24" : "transparent",
                borderWidth: 2,
              }}
            />
          ))}
      </View>
      {!preview && !scanning && (
        <>
          {!!regions.length && (
            <View style={s.row}>
              {regions.map((region, i) => (
                <Button
                  key={i}
                  secondary={i !== active}
                  disabled={action.busy}
                  title={`${i + 1}. ${
                    region.kind === "qr"
                      ? "QR"
                      : region.kind === "text"
                        ? tr("Chữ", "Text")
                        : tr("Vùng tự chọn", "Manual mask")
                  }`}
                  onPress={() => setActive(i)}
                />
              ))}
            </View>
          )}
          {regions[active] && (
            <>
              <Text style={s.muted}>
                {tr(
                  `Di chuyển hoặc đổi kích thước vùng ${active + 1}`,
                  `Move or resize mask ${active + 1}`,
                )}
              </Text>
              <View style={s.row}>
                {buttons.map(([key, step, title]) => (
                  <Button
                    key={`${key}-${step}`}
                    secondary
                    title={title}
                    disabled={action.busy}
                    onPress={() => adjust(key, step)}
                  />
                ))}
              </View>
            </>
          )}
          <View style={s.row}>
            {regions.length < 24 && (
              <Button
                secondary
                disabled={action.busy}
                title={tr("Thêm vùng che", "Add mask")}
                onPress={() => {
                  setActive(regions.length);
                  setRegions([
                    ...regions,
                    { x: 0.3, y: 0.45, w: 0.4, h: 0.1, kind: "manual" },
                  ]);
                }}
              />
            )}
            {regions[active] && (
              <Button
                secondary
                disabled={action.busy}
                title={tr("Bỏ vùng này", "Remove this mask")}
                onPress={() => {
                  setRegions(regions.filter((_, i) => i !== active));
                  setActive(Math.max(0, active - 1));
                }}
              />
            )}
          </View>
        </>
      )}
      <ErrorText error={action.error} />
      {!scanning &&
        (preview ? (
          <>
            <Button
              title={tr("Dùng ảnh đã che", "Use redacted photo")}
              loading={action.busy}
              onPress={() => action.run(confirmPreview)}
            />
            <Button
              secondary
              title={tr("Chỉnh vùng che", "Adjust masks")}
              disabled={action.busy}
              onPress={() => setPreview("")}
            />
          </>
        ) : regions.length ? (
          <Button
            title={tr("Xem trước ảnh đã che", "Preview redacted photo")}
            loading={action.busy}
            onPress={() => action.run(renderPreview)}
          />
        ) : (
          <Button
            title={tr(
              "Ảnh không có thông tin riêng",
              "Photo has no private details",
            )}
            onPress={() => onConfirm(photo, false)}
          />
        ))}
      <Button
        secondary
        title={tr("Đóng kiểm tra ảnh", "Close photo review")}
        disabled={action.busy}
        onPress={onClose}
      />
    </Card>
  );
}
