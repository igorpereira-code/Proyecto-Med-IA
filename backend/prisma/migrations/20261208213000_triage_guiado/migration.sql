-- CreateEnum
CREATE TYPE "TipoPregunta" AS ENUM ('texto', 'si_no', 'opcion_unica', 'opcion_multiple', 'escala');

-- AlterTable
ALTER TABLE "Consulta" ADD COLUMN     "edad_paciente" INTEGER;

-- AlterTable
ALTER TABLE "PreguntaRespuesta" ADD COLUMN     "opciones" JSONB,
ADD COLUMN     "tipo" "TipoPregunta" NOT NULL DEFAULT 'texto';
