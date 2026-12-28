import {
  redirect,
} from "next/navigation";

export default function ExamCodePage() {
  redirect(
    "/login/institute/student-exam/offline"
  );
}