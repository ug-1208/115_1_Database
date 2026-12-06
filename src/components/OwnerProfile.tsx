import { Onboarding } from "./Onboarding";

type OwnerProfileProps = {
  onCreated: () => void;
};

// 首次登入：App 會先導到這裡（尚無 USER）。
// 畫面以毛孩資料為主，最後一步一併建立飼主與寵物，完成後 PetProfile 會自動跳過。
export function OwnerProfile({ onCreated }: OwnerProfileProps) {
  return <Onboarding includeOwner onDone={onCreated} />;
}
