import type { ExperienceBatch, StudentExperience } from "@reactive-resume/schema/student-resume";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@reactive-resume/ui/components/toast";
import { getReadableErrorMessage } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

export function useExperienceLibrary(sampleMode: boolean, localExperiences: StudentExperience[]) {
	const queryClient = useQueryClient();
	const library = useQuery({ ...orpc.studentResume.library.queryOptions(), enabled: !sampleMode });
	const saveEntries = useMutation(orpc.studentResume.addExperiences.mutationOptions());
	const saveBatch = useMutation(orpc.studentResume.saveBatch.mutationOptions());
	const updateEntries = useMutation(orpc.studentResume.updateExperiences.mutationOptions());
	const deleteEntries = useMutation(orpc.studentResume.deleteExperiences.mutationOptions());
	const entries = new Map((library.data ?? []).map((entry) => [entry.id, entry]));
	const unsynced = localExperiences.filter((entry) => !entries.has(entry.id));
	const experiences = sampleMode ? localExperiences : [...entries.values(), ...unsynced];

	async function persist(items: StudentExperience[]) {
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

	/** Saves one entry batch plus the experiences split from it; returns the inserted count, or null on failure. */
	async function persistBatch(batch: ExperienceBatch, items: StudentExperience[]) {
		try {
			const result = await saveBatch.mutateAsync({ batch, experiences: items });
			await queryClient.invalidateQueries({ queryKey: orpc.studentResume.library.key() });
			return result.saved;
		} catch (error) {
			toast.add({ type: "error", description: getReadableErrorMessage(error, "经历未能保存，请重试。") });
			return null;
		}
	}

	/** Updates existing entries by id; returns true on success. */
	async function update(items: StudentExperience[]) {
		try {
			await updateEntries.mutateAsync(items);
			await queryClient.invalidateQueries({ queryKey: orpc.studentResume.library.key() });
			return true;
		} catch (error) {
			toast.add({ type: "error", description: getReadableErrorMessage(error, "经历未能更新，请重试。") });
			return false;
		}
	}

	/** Hard-deletes entries by id; returns true on success. */
	async function remove(ids: string[]) {
		try {
			await deleteEntries.mutateAsync({ ids });
			await queryClient.invalidateQueries({ queryKey: orpc.studentResume.library.key() });
			return true;
		} catch (error) {
			toast.add({ type: "error", description: getReadableErrorMessage(error, "经历未能删除，请重试。") });
			return false;
		}
	}

	return {
		library,
		experiences,
		unsynced,
		persist,
		persistBatch,
		update,
		remove,
		saving: saveEntries.isPending || saveBatch.isPending || updateEntries.isPending || deleteEntries.isPending,
	};
}
