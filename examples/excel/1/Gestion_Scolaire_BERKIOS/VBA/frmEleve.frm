VERSION 5.00
Begin VB.UserForm frmEleve
   Caption         =   "Fiche élève"
   ClientHeight    =   7200
   ClientWidth     =   7800
   StartUpPosition =   2
   Begin VB.Label lblTitre
      Caption         =   "INSCRIPTION D'UN ÉLÈVE"
      Left            =   360
      Top             =   240
      Width           =   7000
      Height          =   480
      FontBold        =   -1
      FontSize        =   16
   End
   Begin VB.Label lMat
      Caption="Matricule": Left=360: Top=900: Width=1500: Height=300
   End
   Begin VB.TextBox txtMatricule
      Left=2100: Top=840: Width=4800: Height=300
   End
   Begin VB.Label lNom
      Caption="Nom": Left=360: Top=1380: Width=1500: Height=300
   End
   Begin VB.TextBox txtNom
      Left=2100: Top=1320: Width=4800: Height=300
   End
   Begin VB.Label lPost
      Caption="Postnom": Left=360: Top=1860: Width=1500: Height=300
   End
   Begin VB.TextBox txtPostnom
      Left=2100: Top=1800: Width=4800: Height=300
   End
   Begin VB.Label lPrenom
      Caption="Prénom": Left=360: Top=2340: Width=1500: Height=300
   End
   Begin VB.TextBox txtPrenom
      Left=2100: Top=2280: Width=4800: Height=300
   End
   Begin VB.Label lSexe
      Caption="Sexe (F/M)": Left=360: Top=2820: Width=1500: Height=300
   End
   Begin VB.ComboBox cboSexe
      Left=2100: Top=2760: Width=1800: Height=300
   End
   Begin VB.Label lDate
      Caption="Date naissance": Left=360: Top=3300: Width=1500: Height=300
   End
   Begin VB.TextBox txtDate
      Left=2100: Top=3240: Width=2400: Height=300
   End
   Begin VB.Label lClasse
      Caption="Classe": Left=360: Top=3780: Width=1500: Height=300
   End
   Begin VB.TextBox txtClasse
      Left=2100: Top=3720: Width=2400: Height=300
   End
   Begin VB.Label lAnnee
      Caption="Année scolaire": Left=360: Top=4260: Width=1500: Height=300
   End
   Begin VB.TextBox txtAnnee
      Left=2100: Top=4200: Width=2400: Height=300
   End
   Begin VB.Label lParent
      Caption="Nom parent": Left=360: Top=4740: Width=1500: Height=300
   End
   Begin VB.TextBox txtParent
      Left=2100: Top=4680: Width=4800: Height=300
   End
   Begin VB.Label lTel
      Caption="Téléphone": Left=360: Top=5220: Width=1500: Height=300
   End
   Begin VB.TextBox txtTelephone
      Left=2100: Top=5160: Width=3000: Height=300
   End
   Begin VB.Label lFrais
      Caption="Frais annuels": Left=360: Top=5700: Width=1500: Height=300
   End
   Begin VB.TextBox txtFrais
      Left=2100: Top=5640: Width=2400: Height=300
   End
   Begin VB.CommandButton cmdEnregistrer
      Caption="ENREGISTRER": Left=2100: Top=6360: Width=2200: Height=600
   End
   Begin VB.CommandButton cmdFermer
      Caption="FERMER": Left=4560: Top=6360: Width=1800: Height=600
   End
End
Attribute VB_Name = "frmEleve"
Attribute VB_PredeclaredId = True
Option Explicit

Private Sub UserForm_Initialize()
    txtMatricule.Value = ProchainMatricule()
    cboSexe.Clear: cboSexe.AddItem "F": cboSexe.AddItem "M"
    txtAnnee.Value = ThisWorkbook.Worksheets("Parametres").Range("B3").Value
End Sub

Private Sub cmdEnregistrer_Click()
    Dim ws As Worksheet, r As Long
    If Trim(txtNom.Value) = "" Or Trim(txtPrenom.Value) = "" Or Trim(txtClasse.Value) = "" Then
        MsgBox "Veuillez saisir au minimum le nom, le prénom et la classe.", vbExclamation: Exit Sub
    End If
    If Not IsNumeric(txtFrais.Value) Or Val(txtFrais.Value) < 0 Then
        MsgBox "Saisissez un montant de frais annuel valide.", vbExclamation: Exit Sub
    End If
    Set ws = ThisWorkbook.Worksheets("Eleves")
    r = ws.Cells(ws.Rows.Count, 1).End(xlUp).Row + 1
    ws.Cells(r, 1).Value = txtMatricule.Value
    ws.Cells(r, 2).Value = Trim(txtNom.Value)
    ws.Cells(r, 3).Value = Trim(txtPostnom.Value)
    ws.Cells(r, 4).Value = Trim(txtPrenom.Value)
    ws.Cells(r, 5).Value = cboSexe.Value
    If IsDate(txtDate.Value) Then ws.Cells(r, 6).Value = CDate(txtDate.Value)
    ws.Cells(r, 7).Value = Trim(txtClasse.Value)
    ws.Cells(r, 8).Value = txtAnnee.Value
    ws.Cells(r, 9).Value = txtParent.Value
    ws.Cells(r, 10).Value = txtTelephone.Value
    ws.Cells(r, 11).Value = CDbl(txtFrais.Value)
    ActualiserTableauBord
    MsgBox "Élève enregistré : " & txtMatricule.Value, vbInformation
    Unload Me
End Sub

Private Sub cmdFermer_Click()
    Unload Me
End Sub
