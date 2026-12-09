import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Experience } from "@reactive-resume/schema/student-resume";
import { toast } from "@reactive-resume/ui/components/toast";
import { orpc } from "@/libs/orpc/client";
import { getReadableErrorMessage } from "@/libs/error-message";

export function useExperienceLibrary(sampleMode: boolean, localExperiences: Experience[]) {
	const queryClient = useQueryClient();
	const library = useQuery({ ...orpc.studentResume.library.queryOptions(), enabled: !sampleMode });
	const saveEntries = useMutation(orpc.studentResume.addExperiences.mutationOptions());
	const entries = new Map((library.data ?? []).map((entry) => [entry.id, entry]));
	const unsynced = localExperiences.filter((entry) => !entries.has(entry.id));
	const experiences = sampleMode ? localExperiences : [...entries.values(), ...unsynced];

	async function persist(items: Experience[]) {
		try {
			for (let offset = 0; offset < items.length; offset += 100) {
				await saveEntries.mutateAsync(items.slice(offset, offset + 100));
			}
			await queryClient.invalidateQueries({ queryKey: orpc.studentResume.library.key() });
			return true;
		} catch (error) {
			toast.add({ type: "error", description: getReadableErrorMessage(error, "经历未能保存，请重试。") });
			return false;
		}
	}

	return { library, experiences, unsynced, persist, saving: saveEntries.isPending };
}
