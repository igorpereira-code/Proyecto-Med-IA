-- AlterTable
ALTER TABLE "Consulta" ADD COLUMN     "explicacion_relacion" TEXT,
ADD COLUMN     "id_consulta_relacionada" INTEGER;

-- CreateIndex
CREATE INDEX "Consulta_id_consulta_relacionada_idx" ON "Consulta"("id_consulta_relacionada");

-- AddForeignKey
ALTER TABLE "Consulta" ADD CONSTRAINT "Consulta_id_consulta_relacionada_fkey" FOREIGN KEY ("id_consulta_relacionada") REFERENCES "Consulta"("id_consulta") ON DELETE SET NULL ON UPDATE CASCADE;