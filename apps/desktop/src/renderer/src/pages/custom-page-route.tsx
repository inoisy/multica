import { useParams } from "react-router-dom";
import { CustomPageView } from "@multica/views/custom-pages";

export function CustomPageRoute() {
  const { id } = useParams<{ id: string }>();
  return id ? <CustomPageView pageId={id} /> : null;
}
